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
} from 'lucide-react';
import Image from 'next/image';
import clsx from 'clsx';
// canvas-confetti di-import secara dinamis saat dibutuhkan untuk mengurangi bundle size
import { Toast, FormNotice } from '@/components/ui/Toast';
import { validateUploadFile, IMAGE_UPLOAD_EXTENSIONS } from '@/utils/fileValidation';
import { authService } from '@/services/authService';
import { galleryService } from '@/services/galleryService';
import { Project } from '@/types';
import { getSafeImageUrl } from '@/utils/imageHelper';
import { getSafeExternalUrl, normalizeHttpUrlInput } from '@/utils/urlHelper';
import { SafeAvatar } from '@/components/ui/SafeAvatar';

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

    // Selected Project for Detail Modal
    const [selectedProject, setSelectedProject] = useState<Project | null>(null);

    // Projects State
    const [projects, setProjects] = useState<Project[]>([]);
    const [showUploadModal, setShowUploadModal] = useState(false);
    const [editingProject, setEditingProject] = useState<Project | null>(null);
    const [showSkillModal, setShowSkillModal] = useState(false);
    const [customSkillInput, setCustomSkillInput] = useState('');
    const [customSkillError, setCustomSkillError] = useState<string | null>(null);
    const [projectToDelete, setProjectToDelete] = useState<string | number | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);
    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Form Upload State
    const [uploadTitle, setUploadTitle] = useState('');
    const [uploadDescription, setUploadDescription] = useState('');
    const [uploadTags, setUploadTags] = useState('');
    const [uploadLink, setUploadLink] = useState('');
    const [uploadGithub, setUploadGithub] = useState('');
    const [uploadFile, setUploadFile] = useState<File | null>(null);
    const [uploadPreview, setUploadPreview] = useState<string | null>(null);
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

                // Filter projects belonging to this student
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

    const persistSkills = async (nextSkills: string[], prevSkills: string[], successMsg: string) => {
        setSkills(nextSkills);
        try {
            await authService.updateProfile({ skills: nextSkills });
            showToast(successMsg, 'success');
        } catch {
            setSkills(prevSkills);
            showToast('Gagal menyimpan keahlian ke server.', 'error');
        }
    };

    const handleAddSkill = (skill: string) => {
        const trimmed = skill.trim();
        if (!trimmed) {
            setCustomSkillError('Tuliskan nama keahlian terlebih dahulu.');
            return;
        }
        if (trimmed.length > 50) {
            setCustomSkillError('Nama keahlian maksimal 50 karakter.');
            return;
        }
        if (skills.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
            setCustomSkillError('Keahlian tersebut sudah ditambahkan.');
            return;
        }
        setCustomSkillError(null);
        const updated = [...skills, trimmed];
        void persistSkills(updated, skills, 'Keahlian berhasil disimpan.');
        setCustomSkillInput('');
        setShowSkillModal(false);
    };

    const handleRemoveSkill = (skillToRemove: string) => {
        const updated = skills.filter(s => s !== skillToRemove);
        void persistSkills(updated, skills, 'Keahlian dihapus.');
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const fileErr = validateUploadFile(file, {
            allowedExtensions: IMAGE_UPLOAD_EXTENSIONS,
            maxSizeMb: 5,
            label: 'Gambar thumbnail',
        });
        if (fileErr) {
            setProjectFormError(fileErr);
            showToast(fileErr, 'error');
            e.target.value = '';
            return;
        }
        if (uploadPreview && uploadPreview.startsWith('blob:')) {
            URL.revokeObjectURL(uploadPreview);
        }
        setProjectFormError(null);
        setUploadFile(file);
        setUploadPreview(URL.createObjectURL(file));
    };

    const resetUploadForm = () => {
        setUploadTitle('');
        setUploadDescription('');
        setUploadTags('');
        setUploadLink('');
        setUploadGithub('');
        setUploadFile(null);
        setProjectFormError(null);
        if (uploadPreview && !editingProject) {
            URL.revokeObjectURL(uploadPreview);
        }
        setUploadPreview(null);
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
        setUploadFile(null);
        setUploadPreview(project.image || null);
        setShowUploadModal(true);
    };

    const handleSubmitProject = async (e: React.FormEvent) => {
        e.preventDefault();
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
        if (!editingProject && !uploadFile) {
            const msg = 'Silakan pilih berkas foto / tangkapan layar thumbnail karya.';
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
        if (uploadFile) {
            formData.append('gambar_thumbnail', uploadFile);
        }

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
                showToast('Karya portofolio berhasil diperbarui.', 'success');
            } else {
                await galleryService.create(formData);
                showToast('Karya portofolio berhasil dipublikasikan.', 'success');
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
        <div className="w-full pb-16 space-y-4">
            {/* Toast Notification */}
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

            {/* Profile Header (Desktop, Tablet & Mobile) - Full Width Edge-to-Edge */}
            <div className="-mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 px-3.5 sm:px-6 lg:px-7 2xl:px-9 -mt-3.5 sm:-mt-6 lg:-mt-7 2xl:-mt-9 pt-4 sm:pt-6 pb-4 border-b border-neutral-200/80 space-y-4">
                {/* Desktop Profile Header */}
                <div className="hidden sm:flex items-start gap-8 md:gap-10">
                    {/* Foto Profil Bersih Tanpa Border Warna-Warni */}
                    <div className="shrink-0 relative">
                        <div className="w-28 h-28 md:w-32 md:h-32 rounded-full overflow-hidden bg-neutral-100 border border-neutral-200/90 shadow-2xs relative">
                            <SafeAvatar src={profile.avatar} name={profile.name} sizes="128px" />
                        </div>
                    </div>

                    {/* Informasi Profil & Tombol Aksi */}
                    <div className="flex-1 min-w-0 space-y-3.5">
                        {/* Baris 1: Nama di Kiri, Tombol Aksi di Kanan */}
                        <div className="flex items-start justify-between gap-4">
                            <div className="min-w-0 flex-1">
                                <h1 className="text-xl md:text-2xl font-bold text-neutral-900 tracking-tight truncate">
                                    {profile.name}
                                </h1>

                                {/* Teks Kelas & Bidang Keahlian di Bawah Nama (Tanpa Border & BG) */}
                                <p className="text-xs font-medium text-neutral-600 mt-1 flex items-center gap-1.5 flex-wrap">
                                    <span>{currentUser?.class || 'XI DTP 2'}</span>
                                    {(currentUser?.subject || currentUser?.bidang_kompetensi?.nama_bidang || currentUser?.bidang?.nama_bidang) && (
                                        <>
                                            <span className="text-neutral-300">·</span>
                                            <span>{currentUser?.subject || currentUser?.bidang_kompetensi?.nama_bidang || currentUser?.bidang?.nama_bidang}</span>
                                        </>
                                    )}
                                </p>
                            </div>

                            {/* Tombol Tambah Karya */}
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

                        {/* Baris 2: Statistik Karya & Suka */}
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

                        {/* Baris 3: Nama & Daftar Keahlian */}
                        <div className="space-y-1.5">
                            <p className="text-xs font-bold text-neutral-900">
                                {currentUser?.nama_lengkap || profile.name}
                            </p>

                            {/* Daftar Keahlian Ringkas */}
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
                                    onClick={() => setShowSkillModal(true)}
                                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-neutral-900 hover:bg-neutral-800 text-white transition-colors cursor-pointer shadow-2xs"
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>Tambah Skill</span>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Mobile Profile Header */}
                <div className="sm:hidden space-y-3 pb-2">
                    <div className="flex items-center gap-4">
                        {/* Foto Profil Mobile Bersih Tanpa Border Warna-Warni */}
                        <div className="w-16 h-16 rounded-full overflow-hidden bg-neutral-100 border border-neutral-200 shrink-0 relative">
                            <SafeAvatar src={profile.avatar} name={profile.name} sizes="64px" />
                        </div>

                        {/* Statistik 3 Kolom */}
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

                    {/* Rincian Profil Mobile */}
                    <div className="space-y-1">
                        <span className="text-xs font-bold text-neutral-900 block">{profile.name}</span>

                        {/* Kelas & Bidang Keahlian di Bawah Nama (Tanpa Border & BG) */}
                        <p className="text-xs font-medium text-neutral-600 flex items-center gap-1.5 flex-wrap">
                            <span>{currentUser?.class || 'XI DTP 2'}</span>
                            {(currentUser?.subject || currentUser?.bidang_kompetensi?.nama_bidang || currentUser?.bidang?.nama_bidang) && (
                                <>
                                    <span className="text-neutral-300">·</span>
                                    <span>{currentUser?.subject || currentUser?.bidang_kompetensi?.nama_bidang || currentUser?.bidang?.nama_bidang}</span>
                                </>
                            )}
                        </p>

                        {/* Keahlian Siswa di Mobile */}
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
                                onClick={() => setShowSkillModal(true)}
                                className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-semibold bg-neutral-900 hover:bg-neutral-800 text-white transition-colors cursor-pointer"
                            >
                                <Plus className="w-3 h-3" />
                                <span>Tambah Skill</span>
                            </button>
                        </div>
                    </div>

                    {/* Tombol Aksi Mobile */}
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

            {/* Section Card Karya: Desktop & Mobile Tanpa Jarak Kiri-Kanan (Edge-to-Edge) */}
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
                            Dokumentasikan hasil praktik, konfigurasi jaringan, atau aplikasi digital Anda di sini.
                        </p>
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
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-0">
                        {projects.map(project => {
                            const imgUrl = getSafeImageUrl(project.image);
                            const hasImage = !!imgUrl && imgUrl.trim().length > 0;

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

                                    {/* Overlay Keterangan Bawah */}
                                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent flex flex-col justify-end p-3.5 text-white">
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

                                    {/* Hover Overlay di Layar Desktop */}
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

            {/* Modal Detail Postingan */}
            {selectedProject && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-6 bg-black/80 backdrop-blur-xs animate-in fade-in duration-200"
                    onClick={() => setSelectedProject(null)}
                >
                    <div
                        className="bg-white rounded-2xl sm:rounded-3xl max-w-4xl w-full max-h-[92vh] sm:max-h-[85vh] overflow-hidden shadow-2xl flex flex-col md:flex-row border border-neutral-200/80"
                        onClick={e => e.stopPropagation()}
                    >
                        {/* Kolom Gambar Kiri */}
                        <div className="relative md:w-3/5 bg-neutral-950 flex items-center justify-center min-h-[200px] md:min-h-[460px]">
                            {getSafeImageUrl(selectedProject.image) ? (
                                <Image
                                    src={getSafeImageUrl(selectedProject.image)}
                                    alt={selectedProject.title}
                                    fill
                                    className="object-contain"
                                />
                            ) : (
                                <div className="flex flex-col items-center justify-center text-neutral-500 gap-2 p-6">
                                    <ImageIcon className="w-12 h-12 stroke-1" />
                                    <p className="text-xs font-mono">Dokumentasi Karya</p>
                                </div>
                            )}
                        </div>

                        {/* Kolom Rincian & Aksi Kanan */}
                        <div className="md:w-2/5 flex flex-col justify-between bg-white p-4 sm:p-5 overflow-y-auto">
                            <div className="space-y-4">
                                {/* Header */}
                                <div className="flex items-center justify-between pb-3 border-b border-neutral-100">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <div className="w-9 h-9 rounded-full overflow-hidden bg-neutral-100 shrink-0 relative border border-neutral-200">
                                            <SafeAvatar src={profile.avatar} name={profile.name} sizes="36px" />
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-xs font-bold text-neutral-900 truncate">{profile.name}</p>
                                            <p className="text-[10px] text-neutral-500 font-mono">{currentUser?.class || 'XI DTP 2'}</p>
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

                                {/* Judul & Deskripsi */}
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

                                {/* Tagar Teknologi */}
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

                                {/* Tautan Eksternal */}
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

                            {/* Tombol Kontrol Bawah */}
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

            {/* Modal: Tambah Karya Baru */}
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
                            <div>
                                <h3 className="font-bold text-sm sm:text-base text-neutral-900">
                                    {editingProject ? 'Edit Karya Portofolio' : 'Unggah Portofolio Baru'}
                                </h3>
                                <p className="text-[11px] text-neutral-500">
                                    {editingProject
                                        ? 'Perbarui rincian atau gambar karya portofolio Anda'
                                        : 'Karya ini akan tampil di halaman portofolio Anda'}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={resetUploadForm}
                                disabled={isSubmitting}
                                className="text-neutral-400 hover:text-neutral-700 p-1.5 rounded-full hover:bg-neutral-100 transition-colors cursor-pointer"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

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
                            {/* Judul Project */}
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

                            {/* Deskripsi */}
                            <div>
                                <label className="block font-semibold text-neutral-700 mb-1">
                                    Deskripsi Singkat Karya
                                </label>
                                <textarea
                                    rows={3}
                                    maxLength={300}
                                    placeholder="Jelaskan peran Anda, spesifikasi peralatan yang digunakan, atau capaian hasil pengujian..."
                                    value={uploadDescription}
                                    onChange={e => setUploadDescription(e.target.value)}
                                    className="w-full p-3 bg-white border border-neutral-200 rounded-xl text-base sm:text-xs text-neutral-900 focus:border-[#D6001C] focus:outline-none resize-none transition-colors"
                                />
                            </div>

                            {/* Upload Thumbnail File */}
                            <div>
                                <label className="block font-semibold text-neutral-700 mb-1">
                                    Foto / Tangkapan Layar Thumbnail {editingProject ? <span className="text-neutral-400 font-normal">(Opsional)</span> : <span className="text-[#D6001C]">*</span>}
                                </label>
                                <input
                                    type="file"
                                    ref={fileInputRef}
                                    accept="image/png,image/jpeg,image/webp"
                                    onChange={handleFileChange}
                                    className="hidden"
                                />

                                {uploadPreview ? (
                                    <div className="flex items-center justify-between p-3 border border-neutral-200 rounded-xl bg-neutral-50/80">
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className="w-12 h-12 rounded-lg overflow-hidden bg-neutral-200 shrink-0 relative border border-neutral-200">
                                                <Image
                                                    src={uploadPreview}
                                                    alt="Preview thumbnail"
                                                    fill
                                                    className="object-cover"
                                                />
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-xs font-bold text-neutral-900 truncate">
                                                    {uploadFile ? uploadFile.name : 'Thumbnail saat ini'}
                                                </p>
                                                <p className="text-[10px] text-neutral-500 font-mono mt-0.5">
                                                    {uploadFile
                                                        ? `${(uploadFile.size / 1024 / 1024).toFixed(2)} MB • Siap diunggah`
                                                        : 'Klik ganti jika ingin memilih gambar baru'}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-1">
                                            <button
                                                type="button"
                                                onClick={() => fileInputRef.current?.click()}
                                                className="px-2.5 py-1 text-[11px] font-semibold text-neutral-700 bg-white border border-neutral-200 rounded-lg hover:bg-neutral-100 transition-colors cursor-pointer"
                                            >
                                                Ganti
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setUploadFile(null);
                                                    if (uploadFile && uploadPreview) {
                                                        URL.revokeObjectURL(uploadPreview);
                                                    }
                                                    setUploadPreview(null);
                                                    if (fileInputRef.current) fileInputRef.current.value = '';
                                                }}
                                                className="p-1.5 text-neutral-400 hover:text-[#D6001C] rounded-lg hover:bg-neutral-100 transition-colors cursor-pointer"
                                                title="Hapus gambar"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <div
                                        onClick={() => fileInputRef.current?.click()}
                                        className={clsx(
                                            'border-2 border-dashed rounded-2xl p-5 text-center cursor-pointer transition-all bg-neutral-50/50 hover:bg-neutral-50 group',
                                            projectFormError?.includes('thumbnail')
                                                ? 'border-[#D6001C] hover:border-[#D6001C] bg-neutral-50'
                                                : 'border-neutral-200 hover:border-neutral-400'
                                        )}
                                    >
                                        <FileUp className="w-6 h-6 text-neutral-400 group-hover:text-neutral-700 mx-auto mb-1.5 transition-colors" />
                                        <p className="text-xs font-bold text-neutral-800">
                                            Klik untuk memilih gambar thumbnail
                                        </p>
                                        <p className="text-[10px] text-neutral-400 mt-0.5">
                                            Format didukung: JPG, PNG, WebP (Maksimal 5 MB)
                                        </p>
                                    </div>
                                )}
                            </div>

                            {/* Tautan Karya */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                <div>
                                    <label className="block font-semibold text-neutral-700 mb-1">
                                        Tautan Demo / Berkas
                                    </label>
                                    <input
                                        type="text"
                                        inputMode="url"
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

                            {/* Teknologi / Tag Digunakan */}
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

                            {/* Tombol Aksi */}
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

            {/* Modal: Tambah Keahlian Teknis */}
            {showSkillModal && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-2xs animate-in fade-in duration-200"
                    onClick={(e) => {
                        if (e.target === e.currentTarget) setShowSkillModal(false);
                    }}
                >
                    <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-neutral-200 space-y-4">
                        <div className="flex items-center justify-between pb-2.5 border-b border-neutral-100">
                            <h3 className="font-bold text-sm text-neutral-900">
                                Tambah Keahlian Teknis
                            </h3>
                            <button
                                type="button"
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
                                    placeholder="Tulis keahlian kustom..."
                                    value={customSkillInput}
                                    onChange={(e) => {
                                        setCustomSkillInput(e.target.value);
                                        if (customSkillError) setCustomSkillError(null);
                                    }}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            handleAddSkill(customSkillInput);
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
                                    onClick={() => handleAddSkill(customSkillInput)}
                                    className="px-3.5 h-10 sm:h-9 bg-neutral-900 hover:bg-neutral-800 text-white rounded-xl text-xs font-semibold cursor-pointer shrink-0 transition-colors"
                                >
                                    Tambah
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
                                Pilihan Rekomendasi Vokasi &amp; IT
                            </p>
                            <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto">
                                {SUGGESTED_SKILLS.map(skill => {
                                    const isAlreadyAdded = skills.includes(skill);
                                    return (
                                        <button
                                            key={skill}
                                            type="button"
                                            onClick={() => handleAddSkill(skill)}
                                            disabled={isAlreadyAdded}
                                            className={clsx(
                                                "px-3 py-1 rounded-full text-xs font-medium border transition-all cursor-pointer",
                                                isAlreadyAdded
                                                    ? "bg-neutral-100 text-neutral-400 border-neutral-100 cursor-not-allowed"
                                                    : "bg-white text-neutral-700 border-neutral-200 hover:border-neutral-900 hover:text-neutral-900"
                                            )}
                                        >
                                            {skill}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal: Konfirmasi Hapus Karya */}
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
                            Yakin ingin menghapus karya <strong className="font-semibold text-neutral-900">{projects.find(p => p.id === projectToDelete)?.title || 'ini'}</strong>? Tindakan ini tidak dapat dibatalkan.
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
