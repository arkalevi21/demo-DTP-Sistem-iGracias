'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import {
    Plus,
    Trash2,
    Image as ImageIcon,
    Github,
    Figma,
    ExternalLink,
    X,
    Check,
    Loader2,
    Heart,
    FileUp,
    Edit3,
    Share2,
    Layers,
    Camera,
    Play,
    AlertCircle,
    Clock,
    ArrowLeft,
} from 'lucide-react';
import Image from 'next/image';
import clsx from 'clsx';
import { Toast, FormNotice } from '@/components/ui/Toast';
import { validateUploadFile } from '@/utils/fileValidation';
import { formatRelativeUploadTime } from '@/utils/dateHelpers';
import { authService } from '@/services/authService';
import { galleryService } from '@/services/galleryService';
import { PortfolioMediaItem, Project } from '@/types';
import { getSafeImageUrl, shouldBypassImageOptimization } from '@/utils/imageHelper';
import { getSafeExternalUrl, normalizeHttpUrlInput } from '@/utils/urlHelper';
import { SafeAvatar } from '@/components/ui/SafeAvatar';
import { MediaCarousel } from '@/components/features/gallery/MediaCarousel';
import { containsProfanity } from '@/utils/profanityFilter';
import {
    MAX_PORTFOLIO_MEDIA,
    MAX_VIDEO_DURATION_SECONDS,
    PORTFOLIO_IMAGE_EXTENSIONS,
    PORTFOLIO_VIDEO_EXTENSIONS,
    compressImageFile,
    compressVideoFile,
    getVideoDurationSeconds,
    isVideoFile,
} from '@/utils/mediaCompression';

interface MediaDraftItem {
    id: string;
    type: 'image' | 'video';
    url: string;
    file?: File;
    existingPath?: string;
}

const SUGGESTED_SKILLS = [
    'Fiber Optic Splicing',
    'Pengukuran OTDR',
    'Terminasi OTB',
    'FTTH & FTTX',
    'MikroTik RouterOS',
    'Cisco Packet Tracer',
    'VLAN Switching',
    'IoT & MQTT',
    'React & Next.js',
    'TypeScript',
    'Tailwind CSS',
    'Laravel API',
    'Flutter Mobile',
    'Figma UI/UX',
    'Network Troubleshooting'
];

export default function PortfolioManagerPage() {
    const [isLoading, setIsLoading] = useState(true);
    const [currentUser, setCurrentUser] = useState<import('@/types').AppUserDTO | null>(null);

    const [profile, setProfile] = useState({
        name: 'Siswa DTP',
        role: 'Siswa DTP',
        avatar: ''
    });

    const [skills, setSkills] = useState<string[]>([]);

    const [selectedProject, setSelectedProject] = useState<Project | null>(null);
    const [mobileFeedTargetId, setMobileFeedTargetId] = useState<string | null>(null);
    const [expandedDescIds, setExpandedDescIds] = useState<Record<string, boolean>>({});

    const [projects, setProjects] = useState<Project[]>([]);
    const [showUploadModal, setShowUploadModal] = useState(false);
    const [editingProject, setEditingProject] = useState<Project | null>(null);
    const [showSkillModal, setShowSkillModal] = useState(false);
    const [stagedSkills, setStagedSkills] = useState<string[]>([]);
    const [isSavingSkills, setIsSavingSkills] = useState(false);
    const [customSkillInput, setCustomSkillInput] = useState('');
    const [customSkillError, setCustomSkillError] = useState<string | null>(null);
    const [projectToDelete, setProjectToDelete] = useState<string | number | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);
    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const [uploadTitle, setUploadTitle] = useState('');
    const [uploadDescription, setUploadDescription] = useState('');
    const [uploadTags, setUploadTags] = useState('');
    const [uploadLink, setUploadLink] = useState('');
    const [uploadGithub, setUploadGithub] = useState('');
    const [mediaDrafts, setMediaDrafts] = useState<MediaDraftItem[]>([]);
    const [isProcessingMedia, setIsProcessingMedia] = useState(false);
    const [mediaProcessStatus, setMediaProcessStatus] = useState<string | null>(null);
    const [projectFormError, setProjectFormError] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const fileInputRef = useRef<HTMLInputElement>(null);

    const showToast = (msg: string, type: 'success' | 'error' = 'success') => {
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        setToast({ message: msg, type });
        toastTimerRef.current = setTimeout(() => setToast(null), 3500);
    };

    const loadData = async () => {
        setLoadError(null);
        try {
            const [user, allProjects] = await Promise.all([
                authService.getCurrentUser(),
                galleryService.getAll()
            ]);

            if (user) {
                setCurrentUser(user);
                setProfile({
                    name: user.nama_lengkap || user.name || 'Siswa DTP',
                    role: `Siswa ${user.class || 'DTP'}`,
                    avatar: user.foto_profil || user.avatar || ''
                });
                setSkills(Array.isArray(user.skills) ? user.skills : []);

                const userProjects = (allProjects || []).filter(p =>
                    String(p.studentId) === String(user.id) ||
                    String(p.student).toLowerCase() === String(user.nama_lengkap || user.name).toLowerCase()
                );
                setProjects(userProjects);
            } else {
                setProjects([]);
            }
        } catch {
            setProjects([]);
            setLoadError('Gagal memuat data portofolio dari server. Periksa koneksi lalu muat ulang.');
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        loadData();
        return () => {
            if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        };
    }, []);

    useEffect(() => {
        if (!mobileFeedTargetId || typeof document === 'undefined') return;
        const raf = requestAnimationFrame(() => {
            const el = document.querySelector(`[data-portfolio-feed-id="${mobileFeedTargetId}"]`);
            if (el) {
                el.scrollIntoView({ behavior: 'auto', block: 'start' });
            }
        });
        return () => cancelAnimationFrame(raf);
    }, [mobileFeedTargetId]);

    const handleOpenProjectView = (project: Project) => {
        if (typeof window !== 'undefined' && window.innerWidth < 768) {
            setMobileFeedTargetId(String(project.id));
            return;
        }
        setSelectedProject(project);
    };
    const persistSkills = async (nextSkills: string[], prevSkills: string[], successMsg: string): Promise<boolean> => {
        try {
            await authService.updateProfile({ skills: nextSkills });
            showToast(successMsg, 'success');
            return true;
        } catch (err: unknown) {
            setSkills(prevSkills);
            showToast((err instanceof Error ? err.message : '') || 'Gagal menyimpan keahlian ke server.', 'error');
            return false;
        }
    };

    const handleOpenSkillModal = () => {
        setStagedSkills([]);
        setCustomSkillInput('');
        setCustomSkillError(null);
        setShowSkillModal(true);
    };

    const handleStageSkill = (skill: string) => {
        const trimmed = skill.trim();
        if (!trimmed) {
            setCustomSkillError('Tuliskan nama keahlian terlebih dahulu.');
            return;
        }
        if (trimmed.length > 50) {
            setCustomSkillError('Nama keahlian maksimal 50 karakter.');
            return;
        }
        if (containsProfanity(trimmed)) {
            setCustomSkillError('Keahlian mengandung kata yang tidak pantas atau kurang sopan.');
            return;
        }
        if (
            skills.some((s) => s.toLowerCase() === trimmed.toLowerCase()) ||
            stagedSkills.some((s) => s.toLowerCase() === trimmed.toLowerCase())
        ) {
            setCustomSkillError('Keahlian tersebut sudah dipilih.');
            return;
        }
        setCustomSkillError(null);
        setStagedSkills((prev) => [...prev, trimmed]);
        setCustomSkillInput('');
    };

    const handleToggleSuggestedStage = (skill: string) => {
        if (skills.some((s) => s.toLowerCase() === skill.toLowerCase())) return;
        setCustomSkillError(null);
        setStagedSkills((prev) =>
            prev.some((s) => s.toLowerCase() === skill.toLowerCase())
                ? prev.filter((s) => s.toLowerCase() !== skill.toLowerCase())
                : [...prev, skill]
        );
    };

    const handleSaveStagedSkills = async () => {
        if (stagedSkills.length === 0 || isSavingSkills) return;
        for (const sk of stagedSkills) {
            if (containsProfanity(sk)) {
                setCustomSkillError(`Keahlian "${sk}" mengandung kata yang tidak pantas.`);
                return;
            }
        }
        setIsSavingSkills(true);
        const updated = [...skills, ...stagedSkills];
        const ok = await persistSkills(updated, skills, `${stagedSkills.length} keahlian berhasil disimpan.`);
        setIsSavingSkills(false);
        if (ok) {
            setStagedSkills([]);
            setShowSkillModal(false);
        }
    };

    const handleRemoveSkill = (skillToRemove: string) => {
        const updated = skills.filter(s => s !== skillToRemove);
        void persistSkills(updated, skills, 'Keahlian dihapus.');
    };

    const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const pickedFiles = Array.from(e.target.files || []);
        e.target.value = '';
        if (pickedFiles.length === 0) return;

        const remainingSlots = MAX_PORTFOLIO_MEDIA - mediaDrafts.length;
        if (remainingSlots <= 0) {
            const msg = `Maksimal ${MAX_PORTFOLIO_MEDIA} foto/video untuk setiap postingan karya.`;
            setProjectFormError(msg);
            showToast(msg, 'error');
            return;
        }

        const filesToProcess = pickedFiles.slice(0, remainingSlots);
        if (pickedFiles.length > remainingSlots) {
            showToast(`Hanya ${remainingSlots} berkas pertama yang ditambahkan (maksimal ${MAX_PORTFOLIO_MEDIA} media).`, 'error');
        }

        setProjectFormError(null);
        setIsProcessingMedia(true);

        const nextItems: MediaDraftItem[] = [];
        try {
            for (let i = 0; i < filesToProcess.length; i++) {
                const file = filesToProcess[i];
                const isVid = isVideoFile(file);
                const fileErr = validateUploadFile(file, {
                    allowedExtensions: isVid ? PORTFOLIO_VIDEO_EXTENSIONS : PORTFOLIO_IMAGE_EXTENSIONS,
                    maxSizeMb: isVid ? 150 : 15,
                    label: isVid ? 'Video karya' : 'Foto karya',
                });
                if (fileErr) {
                    setProjectFormError(fileErr);
                    showToast(fileErr, 'error');
                    continue;
                }

                if (isVid) {
                    setMediaProcessStatus(`Memeriksa durasi video (${i + 1}/${filesToProcess.length})...`);
                    let duration = 0;
                    try {
                        duration = await getVideoDurationSeconds(file);
                    } catch (err: unknown) {
                        const msg = (err instanceof Error ? err.message : '') || 'Video tidak valid.';
                        setProjectFormError(msg);
                        showToast(msg, 'error');
                        continue;
                    }
                    if (duration > MAX_VIDEO_DURATION_SECONDS + 0.2) {
                        const msg = `Video "${file.name}" berdurasi ${Math.ceil(duration)} detik. Maksimal ${MAX_VIDEO_DURATION_SECONDS} detik.`;
                        setProjectFormError(msg);
                        showToast(msg, 'error');
                        continue;
                    }
                    setMediaProcessStatus(`Mengompres video "${file.name}"...`);
                    const compressedVid = await compressVideoFile(file, (pct) => {
                        setMediaProcessStatus(`Mengompres video "${file.name}" (${pct}%)...`);
                    });
                    nextItems.push({
                        id: `vid-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
                        type: 'video',
                        url: URL.createObjectURL(compressedVid),
                        file: compressedVid,
                    });
                } else {
                    setMediaProcessStatus(`Mengoptimalkan foto (${i + 1}/${filesToProcess.length})...`);
                    const compressedImg = await compressImageFile(file);
                    nextItems.push({
                        id: `img-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
                        type: 'image',
                        url: URL.createObjectURL(compressedImg),
                        file: compressedImg,
                    });
                }
            }

            if (nextItems.length > 0) {
                setMediaDrafts((prev) => [...prev, ...nextItems].slice(0, MAX_PORTFOLIO_MEDIA));
            }
        } finally {
            setIsProcessingMedia(false);
            setMediaProcessStatus(null);
        }
    };

    const handleRemoveMediaDraft = (draftId: string) => {
        setMediaDrafts((prev) => {
            const target = prev.find((d) => d.id === draftId);
            if (target?.file && target.url.startsWith('blob:')) {
                URL.revokeObjectURL(target.url);
            }
            return prev.filter((d) => d.id !== draftId);
        });
    };

    const resetUploadForm = () => {
        setUploadTitle('');
        setUploadDescription('');
        setUploadTags('');
        setUploadLink('');
        setUploadGithub('');
        mediaDrafts.forEach((d) => {
            if (d.file && d.url.startsWith('blob:')) URL.revokeObjectURL(d.url);
        });
        setMediaDrafts([]);
        setProjectFormError(null);
        setMediaProcessStatus(null);
        setEditingProject(null);
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
        setShowUploadModal(false);
    };

    const handleOpenEdit = (project: Project) => {
        setProjectFormError(null);
        setEditingProject(project);
        setUploadTitle(project.title);
        setUploadDescription(project.description || '');
        setUploadTags(project.tags ? project.tags.join(', ') : '');
        const rawFallback = project.links?.link_karya || '';
        const fallbackDemo = rawFallback && !rawFallback.toLowerCase().includes('github.com') ? rawFallback : '';
        const fallbackGh = rawFallback && rawFallback.toLowerCase().includes('github.com') ? rawFallback : '';
        setUploadLink(project.links?.demo || fallbackDemo);
        setUploadGithub(project.links?.github || fallbackGh);

        const existingMedia: MediaDraftItem[] =
            project.media && project.media.length > 0
                ? project.media.map((m, idx) => ({
                      id: `ext-${idx}-${m.path || m.url}`,
                      type: m.type,
                      url: m.url,
                      existingPath: m.path || m.url,
                  }))
                : project.image
                ? [{ id: `ext-thumb`, type: 'image', url: getSafeImageUrl(project.image), existingPath: project.image }]
                : [];
        setMediaDrafts(existingMedia);
        setShowUploadModal(true);
    };

    const handleSubmitProject = async (e: React.FormEvent) => {
        e.preventDefault();
        if (isProcessingMedia) {
            showToast('Tunggu proses kompresi media selesai.', 'error');
            return;
        }
        setProjectFormError(null);
        const trimmedTitle = uploadTitle.trim();
        if (!trimmedTitle) {
            const msg = 'Judul karya wajib diisi.';
            setProjectFormError(msg);
            showToast(msg, 'error');
            return;
        }
        if (trimmedTitle.length > 150) {
            const msg = 'Judul karya maksimal 150 karakter.';
            setProjectFormError(msg);
            showToast(msg, 'error');
            return;
        }
        if (
            containsProfanity(trimmedTitle) ||
            containsProfanity(uploadDescription) ||
            containsProfanity(uploadTags)
        ) {
            const msg = 'Judul, deskripsi, atau teknologi karya mengandung kata yang tidak pantas. Harap gunakan bahasa yang sopan.';
            setProjectFormError(msg);
            showToast(msg, 'error');
            return;
        }
        if (mediaDrafts.length === 0) {
            const msg = 'Silakan pilih minimal 1 foto atau video karya (maksimal 5 slide).';
            setProjectFormError(msg);
            showToast(msg, 'error');
            return;
        }

        const rawDemo = uploadLink.trim();
        const rawGithub = uploadGithub.trim();
        let demoLink = '';
        let githubLink = '';

        if (rawDemo) {
            const parsedDemo = normalizeHttpUrlInput(rawDemo);
            if (!parsedDemo) {
                const msg = 'Tautan Demo / Berkas tidak valid. Gunakan URL lengkap (contoh: https://...).';
                setProjectFormError(msg);
                showToast(msg, 'error');
                return;
            }
            if (parsedDemo.length > 1000) {
                const msg = 'Tautan Demo / Berkas maksimal 1000 karakter.';
                setProjectFormError(msg);
                showToast(msg, 'error');
                return;
            }
            demoLink = parsedDemo;
        }

        if (rawGithub) {
            const parsedGithub = normalizeHttpUrlInput(rawGithub);
            if (!parsedGithub) {
                const msg = 'Tautan GitHub tidak valid. Gunakan URL lengkap (contoh: https://github.com/...).';
                setProjectFormError(msg);
                showToast(msg, 'error');
                return;
            }
            if (parsedGithub.length > 1000) {
                const msg = 'Tautan GitHub maksimal 1000 karakter.';
                setProjectFormError(msg);
                showToast(msg, 'error');
                return;
            }
            githubLink = parsedGithub;
        }

        if (uploadTags.trim().length > 255) {
            const msg = 'Teknologi / peralatan digunakan maksimal 255 karakter.';
            setProjectFormError(msg);
            showToast(msg);
            return;
        }

        const formData = new FormData();
        formData.append('judul_karya', trimmedTitle);
        if (uploadDescription.trim()) {
            formData.append('deskripsi', uploadDescription.trim());
        }

        const retainedPaths = mediaDrafts
            .filter((d) => !d.file && d.existingPath)
            .map((d) => d.existingPath as string);
        if (editingProject) {
            formData.append('retained_media', JSON.stringify(retainedPaths));
        }

        mediaDrafts.forEach((d) => {
            if (d.file) {
                formData.append('media[]', d.file);
            }
        });

        const primaryLink = demoLink || githubLink;
        if (primaryLink) {
            formData.append('link_karya', primaryLink);
        }
        if (demoLink) {
            formData.append('link_demo', demoLink);
        }
        if (githubLink) {
            formData.append('link_github', githubLink);
        }
        if (uploadTags.trim()) {
            formData.append('teknologi_digunakan', uploadTags.trim());
        }

        setIsSubmitting(true);
        try {
            if (editingProject) {
                await galleryService.update(editingProject.id, formData);
                showToast('Karya berhasil diperbarui dan menunggu persetujuan ulang Admin.', 'success');
            } else {
                await galleryService.create(formData);
                showToast('Karya diunggah dan menunggu persetujuan Admin sebelum tampil di Galeri.', 'success');
                (async () => {
                    const confetti = (await import('canvas-confetti')).default;
                    confetti({ particleCount: 80, spread: 60, origin: { y: 0.6 } });
                })();
            }
            resetUploadForm();
            await loadData();
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : '';
            const finalMsg = msg || (editingProject ? 'Gagal memperbarui karya portofolio.' : 'Gagal menyimpan karya portofolio.');
            setProjectFormError(finalMsg);
            showToast(finalMsg, 'error');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDeleteProject = async (id: string | number) => {
        setIsDeleting(true);
        try {
            await galleryService.delete(id);
            showToast('Karya berhasil dihapus dari portofolio.', 'success');
            setProjects(prev => prev.filter(p => p.id !== id && p.id_portofolio !== id));
            if (selectedProject && (selectedProject.id === id || selectedProject.id_portofolio === id)) {
                setSelectedProject(null);
            }
            setProjectToDelete(null);
        } catch (err: unknown) {
            showToast((err instanceof Error ? err.message : '') || 'Gagal menghapus karya.', 'error');
        } finally {
            setIsDeleting(false);
        }
    };

    const totalLikes = useMemo(() => {
        return projects.reduce((sum, p) => sum + (p.likes || 0), 0);
    }, [projects]);

    if (isLoading) {
        return (
            <div className="w-full py-24 flex flex-col items-center justify-center gap-2">
                <Loader2 className="w-6 h-6 text-[#D6001C] animate-spin" />
                <p className="text-xs text-neutral-500 font-medium">Memuat profil dan portofolio...</p>
            </div>
        );
    }

    return (
        <div className="w-full max-w-[1680px] mx-auto pb-16 space-y-4">
            <Toast
                message={toast?.message ?? null}
                variant={toast?.type}
                onClose={() => setToast(null)}
            />

            {loadError && (
                <FormNotice
                    variant="error"
                    onClose={() => setLoadError(null)}
                    action={
                        <button
                            type="button"
                            onClick={loadData}
                            className="text-xs font-bold text-[#D6001C] hover:underline cursor-pointer"
                        >
                            Muat Ulang
                        </button>
                    }
                >
                    {loadError}
                </FormNotice>
            )}

            <div className="-mx-3.5 sm:-mx-6 md:mx-0 px-3.5 sm:px-6 -mt-3.5 sm:-mt-6 md:mt-0 pt-4 sm:pt-6 pb-5 border-b md:border border-neutral-200/90 bg-white md:rounded-2xl md:shadow-2xs space-y-4">
                <div className="hidden sm:flex items-start gap-8 md:gap-10">
                    <div className="shrink-0 relative">
                        <div className="w-28 h-28 md:w-32 md:h-32 rounded-full overflow-hidden bg-neutral-100 border border-neutral-200/90 shadow-2xs relative">
                            <SafeAvatar src={profile.avatar} name={profile.name} sizes="128px" />
                        </div>
                    </div>

                    <div className="flex-1 min-w-0 space-y-3.5">
                        <div className="flex items-start justify-between gap-4">
                            <div className="min-w-0 flex-1">
                                <h1 className="text-xl md:text-2xl font-bold text-neutral-900 tracking-tight truncate">
                                    {profile.name}
                                </h1>

                                <p className="text-xs font-medium text-neutral-600 mt-1 flex items-center gap-1.5 flex-wrap">
                                    <span>{currentUser?.class || 'XI DTP'}</span>
                                    {(currentUser?.subject || currentUser?.bidang_kompetensi?.nama_bidang || currentUser?.bidang?.nama_bidang) && (
                                        <>
                                            <span className="text-neutral-300">·</span>
                                            <span>{currentUser?.subject || currentUser?.bidang_kompetensi?.nama_bidang || currentUser?.bidang?.nama_bidang}</span>
                                        </>
                                    )}
                                </p>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                                <button
                                    type="button"
                                    onClick={() => setShowUploadModal(true)}
                                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-bold bg-[#D6001C] hover:bg-[#A30015] active:scale-[0.98] text-white shadow-2xs transition-all cursor-pointer"
                                >
                                    <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                                    <span>Tambah Karya</span>
                                </button>
                            </div>
                        </div>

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
                                <span className="font-bold text-neutral-900 mr-1.5">{skills.length}</span>
                                <span className="text-neutral-600">keahlian</span>
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <div className="flex items-center gap-1.5 flex-wrap pt-1">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 mr-1">
                                    Keahlian:
                                </span>
                                {skills.map(s => (
                                    <span
                                        key={s}
                                        className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-neutral-100 text-neutral-800 border border-neutral-200"
                                    >
                                        <span>{s}</span>
                                        <button
                                            type="button"
                                            onClick={() => handleRemoveSkill(s)}
                                            className="text-neutral-400 hover:text-red-600 transition-colors cursor-pointer"
                                            title="Hapus keahlian"
                                        >
                                            <X className="w-3 h-3" />
                                        </button>
                                    </span>
                                ))}
                                <button
                                    type="button"
                                    onClick={handleOpenSkillModal}
                                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-neutral-900 hover:bg-neutral-800 text-white transition-colors cursor-pointer shadow-2xs"
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>Tambah Skill</span>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="sm:hidden space-y-3 pb-2">
                    <div className="flex items-center gap-4">
                        <div className="w-16 h-16 rounded-full overflow-hidden bg-neutral-100 border border-neutral-200 shrink-0 relative">
                            <SafeAvatar src={profile.avatar} name={profile.name} sizes="64px" />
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
                                <p className="text-base font-bold text-neutral-900 leading-tight">{skills.length}</p>
                                <p className="text-[11px] text-neutral-500">Keahlian</p>
                            </div>
                        </div>
                    </div>

                    <div className="space-y-1">
                        <span className="text-xs font-bold text-neutral-900 block">{profile.name}</span>

                        <p className="text-xs font-medium text-neutral-600 flex items-center gap-1.5 flex-wrap">
                            <span>{currentUser?.class || 'XI DTP'}</span>
                            {(currentUser?.subject || currentUser?.bidang_kompetensi?.nama_bidang || currentUser?.bidang?.nama_bidang) && (
                                <>
                                    <span className="text-neutral-300">·</span>
                                    <span>{currentUser?.subject || currentUser?.bidang_kompetensi?.nama_bidang || currentUser?.bidang?.nama_bidang}</span>
                                </>
                            )}
                        </p>

                        <div className="flex items-center gap-1.5 flex-wrap pt-1.5">
                            {skills.map(s => (
                                <span
                                    key={s}
                                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-neutral-100 text-neutral-700 border border-neutral-200"
                                >
                                    <span>{s}</span>
                                    <button
                                        type="button"
                                        onClick={() => handleRemoveSkill(s)}
                                        className="text-neutral-400 hover:text-red-600 cursor-pointer"
                                    >
                                        <X className="w-3 h-3" />
                                    </button>
                                </span>
                            ))}
                            <button
                                type="button"
                                onClick={handleOpenSkillModal}
                                className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-semibold bg-neutral-900 hover:bg-neutral-800 text-white transition-colors cursor-pointer"
                            >
                                <Plus className="w-3 h-3" />
                                <span>Tambah Skill</span>
                            </button>
                        </div>
                    </div>

                    {projects.length > 0 && (
                        <div className="flex items-center gap-2 pt-1">
                            <button
                                type="button"
                                onClick={() => setShowUploadModal(true)}
                                className="w-full h-9 rounded-xl bg-[#D6001C] hover:bg-[#A30015] text-white font-bold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
                            >
                                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                                <span>Unggah Karya</span>
                            </button>
                        </div>
                    )}
                </div>
            </div>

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

            <div className="-mx-3.5 sm:-mx-6 md:mx-0 px-0">
                {projects.length === 0 ? (
                    <div className="text-center py-20 px-4 border border-dashed border-neutral-200 rounded-none md:rounded-2xl bg-white space-y-3 mx-3.5 sm:mx-6 md:mx-0">
                        <div className="w-12 h-12 rounded-none bg-neutral-100 flex items-center justify-center mx-auto text-neutral-400">
                            <Camera className="w-6 h-6 stroke-1" />
                        </div>
                        <h3 className="text-sm font-bold text-neutral-800">
                            Belum Ada Postingan Karya
                        </h3>
                        <button
                            type="button"
                            onClick={() => setShowUploadModal(true)}
                            className="inline-flex items-center gap-1.5 h-8.5 px-4 rounded-xl bg-[#D6001C] hover:bg-[#A30015] text-white text-xs font-bold cursor-pointer shadow-2xs"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Unggah Karya Pertama</span>
                        </button>
                    </div>
                ) : (
                    <div className="grid grid-cols-3 md:grid-cols-2 lg:grid-cols-3 gap-0.5 md:gap-4">
                        {projects.map(project => {
                            const imgUrl = getSafeImageUrl(project.image);
                            const mediaList: PortfolioMediaItem[] =
                                project.media && project.media.length > 0
                                    ? project.media
                                    : imgUrl
                                    ? [{ type: 'image', url: imgUrl }]
                                    : [];
                            const firstMedia = mediaList[0];
                            const firstMediaUrl = firstMedia?.url ? getSafeImageUrl(firstMedia.url) : imgUrl;
                            const hasMedia = Boolean(firstMediaUrl && firstMediaUrl.trim().length > 0);

                            return (
                                <div
                                    key={project.id}
                                    onClick={() => handleOpenProjectView(project)}
                                    className="group relative aspect-square md:aspect-video w-full bg-neutral-100 overflow-hidden cursor-pointer rounded-none md:rounded-2xl md:border md:border-neutral-200/90 md:shadow-2xs transition-all hover:z-10 md:hover:border-neutral-400"
                                >
                                    {hasMedia && firstMedia?.type === 'video' ? (
                                        <video
                                            src={firstMediaUrl}
                                            muted
                                            playsInline
                                            preload="metadata"
                                            className="w-full h-full object-cover"
                                        />
                                    ) : hasMedia ? (
                                        <Image
                                            src={firstMediaUrl}
                                            alt={project.title}
                                            fill
                                            unoptimized={shouldBypassImageOptimization(firstMediaUrl)}
                                            sizes="(max-width: 768px) 33vw, (max-width: 1024px) 50vw, 33vw"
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

                                    <div className="absolute top-2 left-2 z-10 flex items-center gap-1">
                                        {project.status === 'pending' && (
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/95 text-neutral-900 border border-neutral-200 shadow-2xs">
                                                <Clock className="w-2.5 h-2.5 text-amber-500" />
                                                <span className="hidden sm:inline">Menunggu</span>
                                            </span>
                                        )}
                                        {project.status === 'rejected' && (
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/95 text-[#D6001C] border border-neutral-200 shadow-2xs">
                                                <AlertCircle className="w-2.5 h-2.5 text-[#D6001C]" />
                                                <span>Ditolak</span>
                                            </span>
                                        )}
                                        {(mediaList.length > 1 || firstMedia?.type === 'video') && (
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-black/65 text-white">
                                                {firstMedia?.type === 'video' ? <Play className="w-2.5 h-2.5 fill-white" /> : <Layers className="w-2.5 h-2.5" />}
                                                {mediaList.length > 1 && <span>1/{mediaList.length}</span>}
                                            </span>
                                        )}
                                    </div>

                                    <div className="hidden md:flex absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent flex-col justify-end p-3.5 text-white">
                                        <div className="flex items-center justify-between gap-2">
                                            <h4 className="text-xs sm:text-sm font-bold truncate drop-shadow">
                                                {project.title}
                                            </h4>
                                            <div className="inline-flex items-center gap-1 text-xs font-mono drop-shadow shrink-0">
                                                <Heart className="w-3.5 h-3.5 fill-[#D6001C] text-[#D6001C]" />
                                                <span>{project.likes || 0}</span>
                                            </div>
                                        </div>
                                        {project.tags && project.tags.length > 0 && (
                                            <div className="flex items-center gap-1 mt-1 overflow-hidden">
                                                {project.tags.slice(0, 3).map(tag => (
                                                    <span
                                                        key={tag}
                                                        className="text-[11px] font-mono bg-white/20 backdrop-blur-2xs px-1.5 py-0.5 rounded-none"
                                                    >
                                                        {tag}
                                                    </span>
                                                ))}
                                                {project.tags.length > 3 && (
                                                    <span className="text-[11px] font-mono bg-white/20 px-1.5 py-0.5 rounded-none">
                                                        +{project.tags.length - 3}
                                                    </span>
                                                )}
                                            </div>
                                        )}
                                    </div>

                                    <div className="hidden sm:flex absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity duration-200 items-center justify-center gap-5 text-white font-bold text-sm">
                                        <div className="inline-flex items-center gap-1.5 drop-shadow">
                                            <Heart className="w-4.5 h-4.5 fill-white text-white" />
                                            <span>{project.likes || 0} Suka</span>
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

            {mobileFeedTargetId && (
                <div className="md:hidden fixed inset-0 z-40 bg-white flex flex-col overflow-hidden">
                    <div className="h-14 px-3.5 border-b border-neutral-200/80 bg-white flex items-center justify-between gap-3 shrink-0">
                        <div className="flex items-center gap-2.5 min-w-0">
                            <button
                                type="button"
                                onClick={() => setMobileFeedTargetId(null)}
                                className="w-9 h-9 -ml-1 rounded-full hover:bg-neutral-100 text-neutral-800 flex items-center justify-center cursor-pointer shrink-0"
                                aria-label="Kembali ke profil"
                            >
                                <ArrowLeft className="w-5 h-5" />
                            </button>
                            <div className="min-w-0">
                                <p className="text-sm font-bold text-neutral-900 truncate">Postingan Karya</p>
                                <p className="text-[11px] text-neutral-500 truncate">{profile.name}</p>
                            </div>
                        </div>
                    </div>

                    <div className="flex-1 overflow-y-auto overscroll-contain divide-y divide-neutral-200/80 pb-20">
                        {projects.map((project) => {
                            const idStr = String(project.id);
                            const mediaList: PortfolioMediaItem[] =
                                project.media && project.media.length > 0
                                    ? project.media
                                    : getSafeImageUrl(project.image)
                                    ? [{ type: 'image', url: getSafeImageUrl(project.image) }]
                                    : [];
                            const uploadedLabel = formatRelativeUploadTime(project.createdAt);
                            const isExpanded = Boolean(expandedDescIds[idStr]);
                            const desc = (project.description || '').trim();
                            const isLong = desc.length > 100;
                            const rawDemo = project.links?.demo || (project.links?.link_karya && !project.links.link_karya.toLowerCase().includes('github.com') ? project.links.link_karya : '');
                            const rawGithub = project.links?.github || (project.links?.link_karya && project.links.link_karya.toLowerCase().includes('github.com') ? project.links.link_karya : '');
                            const demoUrl = getSafeExternalUrl(rawDemo);
                            const githubUrl = getSafeExternalUrl(rawGithub);

                            return (
                                <article
                                    key={project.id}
                                    data-portfolio-feed-id={idStr}
                                    className="bg-white pb-4"
                                >
                                    <div className="px-3.5 py-2.5 flex items-center justify-between gap-2.5">
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <div className="w-8 h-8 rounded-full overflow-hidden bg-neutral-100 relative shrink-0 ring-1 ring-neutral-200">
                                                <SafeAvatar src={profile.avatar} name={profile.name} sizes="32px" />
                                            </div>
                                            <div className="min-w-0">
                                                <p className="font-bold text-neutral-900 text-[13px] truncate">{profile.name}</p>
                                                <p className="text-[11px] text-neutral-500 truncate">
                                                    {currentUser?.class || 'XI DTP'}
                                                    {currentUser?.subject ? ` · ${currentUser.subject}` : ''}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-1 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setMobileFeedTargetId(null);
                                                    handleOpenEdit(project);
                                                }}
                                                className="h-8 px-2.5 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-800 inline-flex items-center gap-1 cursor-pointer"
                                            >
                                                <Edit3 className="w-3.5 h-3.5" />
                                                <span>Edit</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setProjectToDelete(project.id)}
                                                className="w-8 h-8 rounded-lg border border-neutral-200 bg-white hover:border-[#D6001C] text-neutral-500 hover:text-[#D6001C] inline-flex items-center justify-center cursor-pointer"
                                                title="Hapus karya"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    </div>

                                    <MediaCarousel
                                        items={mediaList}
                                        title={project.title}
                                        aspectClass="aspect-[4/3] w-full bg-neutral-100"
                                        objectFit="cover"
                                    />

                                    {project.status === 'pending' && (
                                        <div className="px-3.5 py-2.5 bg-white border-b border-neutral-200/80 border-l-4 border-l-amber-500 flex items-center gap-2 text-xs font-semibold text-neutral-800">
                                            <Clock className="w-4 h-4 text-amber-500 shrink-0" />
                                            <span>Menunggu Persetujuan Admin</span>
                                        </div>
                                    )}
                                    {project.status === 'rejected' && (
                                        <div className="px-3.5 py-2.5 bg-white border-b border-neutral-200/80 border-l-4 border-l-[#D6001C] space-y-0.5 text-xs">
                                            <div className="flex items-center gap-2 font-bold text-[#D6001C]">
                                                <AlertCircle className="w-4 h-4 shrink-0" />
                                                <span>Ditolak Admin</span>
                                            </div>
                                            {project.catatanAdmin && (
                                                <p className="text-[11px] text-neutral-600 pl-6">{project.catatanAdmin}</p>
                                            )}
                                        </div>
                                    )}

                                    <div className="px-3.5 pt-2.5 pb-1 flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-2 text-[13px] font-bold text-neutral-900">
                                            <Heart className="w-5 h-5 text-[#D6001C] fill-[#D6001C]" />
                                            <span>{project.likes || 0} suka</span>
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            {demoUrl && (
                                                <a
                                                    href={demoUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center gap-1 h-7 px-2.5 bg-[#D6001C] text-white text-[11px] font-semibold rounded-full"
                                                >
                                                    <ExternalLink className="w-3 h-3" />
                                                    <span>Demo</span>
                                                </a>
                                            )}
                                            {githubUrl && githubUrl !== demoUrl && (
                                                <a
                                                    href={githubUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center gap-1 h-7 px-2.5 bg-neutral-900 text-white text-[11px] font-semibold rounded-full"
                                                >
                                                    <Github className="w-3 h-3" />
                                                    <span>GitHub</span>
                                                </a>
                                            )}
                                        </div>
                                    </div>

                                    <div className="px-3.5 space-y-1">
                                        <div className="text-[13px] text-neutral-800 leading-snug">
                                            <span className="font-bold text-neutral-900 mr-1.5">{project.title}</span>
                                            {desc && (
                                                <>
                                                    <span className="text-neutral-700 whitespace-pre-line">
                                                        {isExpanded || !isLong ? desc : `${desc.slice(0, 95)}...`}
                                                    </span>
                                                    {isLong && (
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
                                                            {isExpanded ? 'sembunyikan' : 'selengkapnya'}
                                                        </button>
                                                    )}
                                                </>
                                            )}
                                        </div>
                                        {project.tags && project.tags.length > 0 && (
                                            <div className="flex flex-wrap gap-x-1.5 gap-y-0.5 pt-0.5">
                                                {project.tags.map((tag) => (
                                                    <span key={tag} className="text-xs font-mono text-neutral-500">
                                                        #{tag}
                                                    </span>
                                                ))}
                                            </div>
                                        )}
                                        {uploadedLabel && (
                                            <p className="text-[11px] text-neutral-400 font-medium pt-0.5">{uploadedLabel}</p>
                                        )}
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                </div>
            )}

            {selectedProject && (
                <div
                    className="hidden md:flex fixed inset-0 z-50 items-center justify-center p-4 sm:p-6 bg-black/80 backdrop-blur-xs animate-in fade-in duration-200"
                    onClick={() => setSelectedProject(null)}
                >
                    <div
                        className="bg-white rounded-2xl sm:rounded-3xl max-w-4xl w-full max-h-[92vh] sm:max-h-[85vh] overflow-hidden shadow-2xl flex flex-col md:flex-row border border-neutral-200/80"
                        onClick={e => e.stopPropagation()}
                    >
                        <div className="relative md:w-3/5 bg-neutral-950 flex items-center justify-center min-h-[240px] md:min-h-[460px]">
                            <MediaCarousel
                                items={
                                    selectedProject.media && selectedProject.media.length > 0
                                        ? selectedProject.media
                                        : getSafeImageUrl(selectedProject.image)
                                        ? [{ type: 'image', url: getSafeImageUrl(selectedProject.image) }]
                                        : []
                                }
                                title={selectedProject.title}
                                aspectClass="w-full h-full min-h-[240px] md:min-h-[460px]"
                                objectFit="contain"
                            />
                        </div>

                        <div className="md:w-2/5 flex flex-col justify-between bg-white p-4 sm:p-5 overflow-y-auto">
                            <div className="space-y-4">
                                <div className="flex items-center justify-between pb-3 border-b border-neutral-100">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <div className="w-9 h-9 rounded-full overflow-hidden bg-neutral-100 shrink-0 relative border border-neutral-200">
                                            <SafeAvatar src={profile.avatar} name={profile.name} sizes="36px" />
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-xs font-bold text-neutral-900 truncate">{profile.name}</p>
                                            <p className="text-[11px] text-neutral-500 truncate">
                                                {currentUser?.class || 'XI DTP'}
                                                {formatRelativeUploadTime(selectedProject.createdAt)
                                                    ? ` · ${formatRelativeUploadTime(selectedProject.createdAt)}`
                                                    : ''}
                                            </p>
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
                                    {selectedProject.status === 'pending' && (
                                        <div className="px-3 py-2.5 rounded-xl bg-white border border-neutral-200 border-l-4 border-l-amber-500 flex items-center gap-2 text-xs font-semibold text-neutral-800">
                                            <Clock className="w-4 h-4 text-amber-500 shrink-0" />
                                            <span>Menunggu Persetujuan Admin</span>
                                        </div>
                                    )}
                                    {selectedProject.status === 'rejected' && (
                                        <div className="px-3 py-2.5 rounded-xl bg-white border border-neutral-200 border-l-4 border-l-[#D6001C] text-xs space-y-1">
                                            <div className="flex items-center gap-2 font-bold text-[#D6001C]">
                                                <AlertCircle className="w-4 h-4 shrink-0" />
                                                <span>Ditolak Admin</span>
                                            </div>
                                            {selectedProject.catatanAdmin && (
                                                <p className="text-[11px] text-neutral-600 pl-6 leading-snug">
                                                    {selectedProject.catatanAdmin}
                                                </p>
                                            )}
                                        </div>
                                    )}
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
                                            {selectedProject.tags.map(t => (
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
                                            const rawDemo = selectedProject.links?.demo || (selectedProject.links?.link_karya && !selectedProject.links.link_karya.toLowerCase().includes('github.com') ? selectedProject.links.link_karya : '');
                                            const rawGithub = selectedProject.links?.github || (selectedProject.links?.link_karya && selectedProject.links.link_karya.toLowerCase().includes('github.com') ? selectedProject.links.link_karya : '');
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
                                    <div className="inline-flex items-center gap-1.5 font-bold text-neutral-800">
                                        <Heart className="w-4 h-4 text-[#D6001C] fill-[#D6001C]" />
                                        <span>{selectedProject.likes || 0} Suka</span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
                                                const shareUrl = `${window.location.origin}/gallery?project=${selectedProject.id}`;
                                                navigator.clipboard
                                                    .writeText(shareUrl)
                                                    .then(() => showToast('Tautan karya berhasil disalin.', 'success'))
                                                    .catch(() => showToast('Gagal menyalin tautan karya.', 'error'));
                                            } else {
                                                showToast('Fitur salin tautan tidak didukung pada browser ini.', 'error');
                                            }
                                        }}
                                        className="inline-flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-900 font-semibold cursor-pointer"
                                    >
                                        <Share2 className="w-3.5 h-3.5" />
                                        <span>Bagikan</span>
                                    </button>
                                </div>

                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const proj = selectedProject;
                                            setSelectedProject(null);
                                            handleOpenEdit(proj);
                                        }}
                                        className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-800 text-xs font-bold transition-colors cursor-pointer"
                                    >
                                        <Edit3 className="w-3.5 h-3.5" />
                                        <span>Edit Karya</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const id = selectedProject.id;
                                            setSelectedProject(null);
                                            setProjectToDelete(id);
                                        }}
                                        className="h-9 px-3 rounded-xl bg-white hover:bg-neutral-50 border border-red-300 text-[#D6001C] text-xs font-bold transition-colors cursor-pointer"
                                        title="Hapus karya"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {showUploadModal && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center p-3.5 sm:p-4 bg-black/60 backdrop-blur-2xs animate-in fade-in duration-200 overflow-hidden"
                    onClick={(e) => {
                        if (e.target === e.currentTarget && !isSubmitting) resetUploadForm();
                    }}
                >
                    <div
                        className="bg-white rounded-2xl max-w-lg w-full p-4 sm:p-6 shadow-2xl border border-neutral-200 max-h-[86vh] overflow-y-auto overflow-x-hidden touch-pan-y overscroll-x-none"
                        role="dialog"
                        aria-modal="true"
                    >
                        <div className="flex items-center justify-between pb-3 border-b border-neutral-100 mb-3.5 sm:mb-4">
                            <h3 className="font-bold text-sm sm:text-base text-neutral-900">
                                {editingProject ? 'Edit Karya Portofolio' : 'Unggah Portofolio Baru'}
                            </h3>
                            <button
                                type="button"
                                onClick={resetUploadForm}
                                disabled={isSubmitting}
                                className="text-neutral-400 hover:text-neutral-700 p-1.5 rounded-full hover:bg-neutral-100 transition-colors cursor-pointer"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        {editingProject?.status === 'approved' && (
                            <div className="mb-3.5 px-3.5 py-2.5 rounded-xl bg-white border border-neutral-200 border-l-4 border-l-amber-500 flex items-start gap-2 text-xs text-neutral-700">
                                <Clock className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                                <span>Mengedit karya yang sudah tayang akan mengembalikan statusnya ke Menunggu Persetujuan Admin.</span>
                            </div>
                        )}

                        {projectFormError && (
                            <FormNotice
                                variant="error"
                                className="mb-3.5"
                                onClose={() => setProjectFormError(null)}
                            >
                                {projectFormError}
                            </FormNotice>
                        )}

                        <form onSubmit={handleSubmitProject} noValidate className="space-y-3.5 text-xs">
                            <div>
                                <label className="block font-semibold text-neutral-700 mb-1">
                                    Judul Karya / Proyek <span className="text-[#D6001C]">*</span>
                                </label>
                                <input
                                    type="text"
                                    maxLength={150}
                                    placeholder="Contoh: Instalasi Kabel Drop Core FTTH & Terminasi OTB"
                                    value={uploadTitle}
                                    onChange={(e) => {
                                        setUploadTitle(e.target.value);
                                        if (projectFormError?.includes('Judul')) setProjectFormError(null);
                                    }}
                                    className={clsx(
                                        'w-full h-10 sm:h-9 px-3 bg-white border rounded-xl text-base sm:text-xs text-neutral-900 focus:outline-none transition-colors',
                                        projectFormError?.includes('Judul')
                                            ? 'border-red-500 focus:border-red-600'
                                            : 'border-neutral-200 focus:border-[#D6001C]'
                                    )}
                                />
                            </div>

                            <div>
                                <label className="block font-semibold text-neutral-700 mb-1">
                                    Deskripsi Singkat Karya
                                </label>
                                <textarea
                                    rows={3}
                                    maxLength={300}
                                    placeholder="Deskripsi singkat karya..."
                                    value={uploadDescription}
                                    onChange={e => setUploadDescription(e.target.value)}
                                    className="w-full p-3 bg-white border border-neutral-200 rounded-xl text-base sm:text-xs text-neutral-900 focus:border-[#D6001C] focus:outline-none resize-none transition-colors"
                                />
                            </div>

                            <div>
                                <div className="flex items-center justify-between gap-2 mb-1">
                                    <label className="block font-semibold text-neutral-700">
                                        Slide Foto &amp; Video Karya <span className="text-[#D6001C]">*</span>
                                    </label>
                                    <span className="text-[11px] font-mono font-bold text-neutral-500">
                                        {mediaDrafts.length}/{MAX_PORTFOLIO_MEDIA} slide
                                    </span>
                                </div>
                                <input
                                    type="file"
                                    ref={fileInputRef}
                                    multiple
                                    accept="image/png,image/jpeg,image/webp,video/mp4,video/webm,video/quicktime"
                                    onChange={handleFilesSelected}
                                    className="hidden"
                                />

                                {mediaProcessStatus && (
                                    <div className="mb-2.5 p-2.5 rounded-xl bg-neutral-100 border border-neutral-200 flex items-center gap-2 text-xs text-neutral-800 font-medium">
                                        <Loader2 className="w-3.5 h-3.5 text-[#D6001C] animate-spin shrink-0" />
                                        <span className="truncate">{mediaProcessStatus}</span>
                                    </div>
                                )}

                                {mediaDrafts.length > 0 && (
                                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 mb-2.5">
                                        {mediaDrafts.map((item, idx) => (
                                            <div
                                                key={item.id}
                                                className="relative aspect-square rounded-xl overflow-hidden bg-neutral-900 border border-neutral-200 group"
                                            >
                                                {item.type === 'video' ? (
                                                    <video
                                                        src={getSafeImageUrl(item.url)}
                                                        muted
                                                        playsInline
                                                        preload="metadata"
                                                        className="w-full h-full object-cover"
                                                    />
                                                ) : (
                                                    <Image
                                                        src={getSafeImageUrl(item.url)}
                                                        alt={`Slide ${idx + 1}`}
                                                        fill
                                                        unoptimized
                                                        className="object-cover"
                                                    />
                                                )}
                                                <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-white font-mono text-[9px] font-bold">
                                                    {idx + 1}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveMediaDraft(item.id)}
                                                    className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/75 hover:bg-[#D6001C] text-white flex items-center justify-center transition-colors cursor-pointer"
                                                    title="Hapus slide"
                                                >
                                                    <X className="w-3 h-3" />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {mediaDrafts.length < MAX_PORTFOLIO_MEDIA && (
                                    <div
                                        onClick={() => !isProcessingMedia && fileInputRef.current?.click()}
                                        className={clsx(
                                            'border-2 border-dashed rounded-2xl p-4 text-center cursor-pointer transition-all bg-neutral-50/50 hover:bg-neutral-50 group',
                                            projectFormError?.includes('slide') || projectFormError?.includes('Video')
                                                ? 'border-[#D6001C]'
                                                : 'border-neutral-200 hover:border-neutral-400',
                                            isProcessingMedia && 'opacity-60 pointer-events-none'
                                        )}
                                    >
                                        <FileUp className="w-5 h-5 text-neutral-400 group-hover:text-neutral-700 mx-auto mb-1 transition-colors" />
                                        <p className="text-xs font-bold text-neutral-800">
                                            {mediaDrafts.length === 0
                                                ? 'Pilih foto atau video karya (maks. 5 slide)'
                                                : `Tambah slide lagi (${MAX_PORTFOLIO_MEDIA - mediaDrafts.length} slot tersisa)`}
                                        </p>
                                        <p className="text-[10px] text-neutral-500 mt-0.5">
                                            Foto (JPG/PNG/WebP) atau Video maks. {MAX_VIDEO_DURATION_SECONDS} detik (otomatis dikompres)
                                        </p>
                                    </div>
                                )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                <div>
                                    <label className="block font-semibold text-neutral-700 mb-1">
                                        Tautan Demo / Berkas
                                    </label>
                                    <input
                                        type="text"
                                        inputMode="url"
                                        maxLength={1000}
                                        placeholder="https://drive.google.com/... atau tautan..."
                                        value={uploadLink}
                                        onChange={(e) => {
                                            setUploadLink(e.target.value);
                                            if (projectFormError?.includes('Demo')) setProjectFormError(null);
                                        }}
                                        className={clsx(
                                            'w-full h-10 sm:h-9 px-3 bg-white border rounded-xl text-base sm:text-xs text-neutral-900 focus:outline-none transition-colors',
                                            projectFormError?.includes('Demo')
                                                ? 'border-red-500 focus:border-red-600'
                                                : 'border-neutral-200 focus:border-[#D6001C]'
                                        )}
                                    />
                                </div>
                                <div>
                                    <label className="block font-semibold text-neutral-700 mb-1">
                                        Tautan GitHub (Opsional)
                                    </label>
                                    <input
                                        type="text"
                                        inputMode="url"
                                        maxLength={1000}
                                        placeholder="https://github.com/..."
                                        value={uploadGithub}
                                        onChange={(e) => {
                                            setUploadGithub(e.target.value);
                                            if (projectFormError?.includes('GitHub')) setProjectFormError(null);
                                        }}
                                        className={clsx(
                                            'w-full h-10 sm:h-9 px-3 bg-white border rounded-xl text-base sm:text-xs text-neutral-900 focus:outline-none transition-colors',
                                            projectFormError?.includes('GitHub')
                                                ? 'border-red-500 focus:border-red-600'
                                                : 'border-neutral-200 focus:border-[#D6001C]'
                                        )}
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block font-semibold text-neutral-700 mb-1">
                                    Teknologi / Peralatan Digunakan (Pisahkan dengan koma)
                                </label>
                                <input
                                    type="text"
                                    maxLength={255}
                                    placeholder="Contoh: OTDR, Fusion Splicer, OTB, MikroTik"
                                    value={uploadTags}
                                    onChange={(e) => {
                                        setUploadTags(e.target.value);
                                        if (projectFormError?.includes('Teknologi')) setProjectFormError(null);
                                    }}
                                    className={clsx(
                                        'w-full h-10 sm:h-9 px-3 bg-white border rounded-xl text-base sm:text-xs text-neutral-900 focus:outline-none transition-colors',
                                        projectFormError?.includes('Teknologi')
                                            ? 'border-red-500 focus:border-red-600'
                                            : 'border-neutral-200 focus:border-[#D6001C]'
                                    )}
                                />
                            </div>

                            <div className="pt-2 flex items-center justify-end gap-2 border-t border-neutral-100">
                                <button
                                    type="button"
                                    onClick={resetUploadForm}
                                    disabled={isSubmitting}
                                    className="h-9 px-4 text-neutral-600 font-semibold hover:bg-neutral-100 rounded-xl cursor-pointer transition-colors"
                                >
                                    Batal
                                </button>
                                <button
                                    type="submit"
                                    disabled={isSubmitting}
                                    className="inline-flex items-center gap-1.5 h-9 px-4 bg-[#D6001C] hover:bg-[#A30015] active:scale-[0.98] text-white font-semibold rounded-xl shadow-2xs transition-all cursor-pointer disabled:opacity-50"
                                >
                                    {isSubmitting ? (
                                        <>
                                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                            <span>{editingProject ? 'Menyimpan...' : 'Mengunggah...'}</span>
                                        </>
                                    ) : (
                                        <>
                                            <Check className="w-3.5 h-3.5" />
                                            <span>{editingProject ? 'Simpan Perubahan' : 'Publikasikan Karya'}</span>
                                        </>
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {showSkillModal && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-2xs animate-in fade-in duration-200"
                    onClick={(e) => {
                        if (e.target === e.currentTarget && !isSavingSkills) setShowSkillModal(false);
                    }}
                >
                    <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-neutral-200 space-y-4">
                        <div className="flex items-center justify-between pb-2.5 border-b border-neutral-100">
                            <div>
                                <h3 className="font-bold text-sm text-neutral-900">
                                    Tambah Keahlian Teknis
                                </h3>
                                <p className="text-[11px] text-neutral-500">
                                    Pilih beberapa keahlian sekaligus lalu tekan Simpan.
                                </p>
                            </div>
                            <button
                                type="button"
                                disabled={isSavingSkills}
                                onClick={() => setShowSkillModal(false)}
                                className="text-neutral-400 hover:text-neutral-700 p-1.5 rounded-full hover:bg-neutral-100 transition-colors cursor-pointer"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <div className="space-y-1.5">
                            <div className="flex gap-2">
                                <input
                                    type="text"
                                    maxLength={50}
                                    placeholder="Tulis keahlian kustom lalu tambah ke daftar..."
                                    value={customSkillInput}
                                    onChange={(e) => {
                                        setCustomSkillInput(e.target.value);
                                        if (customSkillError) setCustomSkillError(null);
                                    }}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            handleStageSkill(customSkillInput);
                                        }
                                    }}
                                    className={clsx(
                                        'flex-1 h-10 sm:h-9 px-3 text-base sm:text-xs bg-white border rounded-xl focus:outline-none text-neutral-900 transition-colors',
                                        customSkillError
                                            ? 'border-red-500 focus:border-red-600'
                                            : 'border-neutral-200 focus:border-[#D6001C]'
                                    )}
                                />
                                <button
                                    type="button"
                                    onClick={() => handleStageSkill(customSkillInput)}
                                    className="px-3.5 h-10 sm:h-9 bg-neutral-100 hover:bg-neutral-200 text-neutral-900 border border-neutral-200 rounded-xl text-xs font-semibold cursor-pointer shrink-0 transition-colors"
                                >
                                    + Daftar
                                </button>
                            </div>
                            {customSkillError && (
                                <p role="alert" className="text-[11px] font-medium text-[#D6001C]">
                                    {customSkillError}
                                </p>
                            )}
                        </div>

                        <div>
                            <p className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider mb-2">
                                Pilihan Rekomendasi Vokasi &amp; IT (Multi-Pilih)
                            </p>
                            <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto">
                                {SUGGESTED_SKILLS.map(skill => {
                                    const isAlreadySaved = skills.some((s) => s.toLowerCase() === skill.toLowerCase());
                                    const isStaged = stagedSkills.some((s) => s.toLowerCase() === skill.toLowerCase());
                                    return (
                                        <button
                                            key={skill}
                                            type="button"
                                            onClick={() => handleToggleSuggestedStage(skill)}
                                            disabled={isAlreadySaved}
                                            className={clsx(
                                                'inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium border transition-all cursor-pointer',
                                                isAlreadySaved
                                                    ? 'bg-neutral-100 text-neutral-400 border-neutral-100 cursor-not-allowed'
                                                    : isStaged
                                                    ? 'bg-neutral-900 text-white border-neutral-900'
                                                    : 'bg-white text-neutral-700 border-neutral-200 hover:border-neutral-900 hover:text-neutral-900'
                                            )}
                                        >
                                            {isStaged && <Check className="w-3 h-3" />}
                                            <span>{skill}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {stagedSkills.length > 0 && (
                            <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 space-y-2">
                                <p className="text-[11px] font-bold text-neutral-600">
                                    Dipilih untuk disimpan ({stagedSkills.length}):
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                    {stagedSkills.map((sk) => (
                                        <span
                                            key={sk}
                                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white border border-neutral-300 text-neutral-900"
                                        >
                                            <span>{sk}</span>
                                            <button
                                                type="button"
                                                onClick={() => setStagedSkills((prev) => prev.filter((item) => item !== sk))}
                                                className="text-neutral-400 hover:text-[#D6001C] cursor-pointer"
                                            >
                                                <X className="w-3 h-3" />
                                            </button>
                                        </span>
                                    ))}
                                </div>
                            </div>
                        )}

                        <div className="pt-2 border-t border-neutral-100 flex items-center justify-end gap-2">
                            <button
                                type="button"
                                disabled={isSavingSkills}
                                onClick={() => setShowSkillModal(false)}
                                className="h-9 px-4 rounded-xl text-xs font-semibold text-neutral-600 hover:bg-neutral-100 cursor-pointer"
                            >
                                Batal
                            </button>
                            <button
                                type="button"
                                disabled={stagedSkills.length === 0 || isSavingSkills}
                                onClick={handleSaveStagedSkills}
                                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl text-xs font-bold text-white bg-[#D6001C] hover:bg-[#A30015] disabled:opacity-40 cursor-pointer"
                            >
                                {isSavingSkills && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                <span>Simpan Skill ({stagedSkills.length})</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {projectToDelete !== null && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-2xs animate-in fade-in duration-150 cursor-pointer"
                    onClick={() => !isDeleting && setProjectToDelete(null)}
                >
                    <div
                        className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-5 border border-neutral-200/90 space-y-3.5 animate-in zoom-in-95 duration-150 cursor-default"
                        role="dialog"
                        aria-modal="true"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-2">
                                <Trash2 className="w-5 h-5 text-[#D6001C] shrink-0" />
                                <h3 className="font-bold text-sm sm:text-base text-neutral-900 leading-tight">
                                    Hapus Portofolio?
                                </h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => !isDeleting && setProjectToDelete(null)}
                                className="p-1.5 text-neutral-400 hover:text-neutral-700 rounded-full hover:bg-neutral-100 transition-colors cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <p className="text-xs text-neutral-600 leading-relaxed">
                            Hapus karya <strong className="font-semibold text-neutral-900">{projects.find(p => p.id === projectToDelete)?.title || 'ini'}</strong>?
                        </p>

                        <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                                type="button"
                                onClick={() => setProjectToDelete(null)}
                                disabled={isDeleting}
                                className="h-9 px-4 rounded-xl text-xs font-semibold text-neutral-700 bg-neutral-100 hover:bg-neutral-200 transition-colors cursor-pointer"
                            >
                                Batal
                            </button>
                            <button
                                type="button"
                                onClick={() => handleDeleteProject(projectToDelete)}
                                disabled={isDeleting}
                                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl text-xs font-bold text-white bg-[#D6001C] hover:bg-[#A30015] active:scale-[0.98] transition-all disabled:opacity-50 cursor-pointer"
                            >
                                {isDeleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                <span>{isDeleting ? 'Menghapus...' : 'Hapus'}</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
