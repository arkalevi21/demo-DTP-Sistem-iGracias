'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import {
    Plus,
    Trash2,
    Save,
    Image as ImageIcon,
    Github,
    Figma,
    ExternalLink,
    X,
    Check,
    Loader2,
    Heart,
    FileUp,
    CheckCircle2,
    Edit3,
    ArrowLeft,
    Share2,
    Layers,
    Camera
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import clsx from 'clsx';
// canvas-confetti di-import secara dinamis saat dibutuhkan untuk mengurangi bundle size
import { useSidebar } from '@/components/SidebarContext';
import { authService } from '@/services/authService';
import { galleryService } from '@/services/galleryService';
import { Project } from '@/types';
import { getSafeAvatarUrl, getSafeImageUrl } from '@/utils/imageHelper';

const SKILLS_STORAGE_KEY = 'dtp_student_skills';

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
    const { userRole } = useSidebar();
    const [isLoading, setIsLoading] = useState(true);
    const [isEditingBio, setIsEditingBio] = useState(false);
    const [currentUser, setCurrentUser] = useState<import('@/types').AppUserDTO | null>(null);

    const [profile, setProfile] = useState({
        name: 'Siswa DTP',
        role: 'Siswa DTP',
        bio: 'Peserta program Digital Talent SMK Telkom Sidoarjo.',
        avatar: ''
    });

    const [skills, setSkills] = useState<string[]>([
        'Fiber Optic Splicing',
        'Pengukuran OTDR',
        'MikroTik RouterOS',
        'React & Next.js'
    ]);

    // Selected Project for Detail Modal
    const [selectedProject, setSelectedProject] = useState<Project | null>(null);

    // Projects State
    const [projects, setProjects] = useState<Project[]>([]);
    const [showUploadModal, setShowUploadModal] = useState(false);
    const [editingProject, setEditingProject] = useState<Project | null>(null);
    const [showSkillModal, setShowSkillModal] = useState(false);
    const [customSkillInput, setCustomSkillInput] = useState('');
    const [projectToDelete, setProjectToDelete] = useState<string | number | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);
    const [toastMessage, setToastMessage] = useState<string | null>(null);

    // Form Upload State
    const [uploadTitle, setUploadTitle] = useState('');
    const [uploadDescription, setUploadDescription] = useState('');
    const [uploadTags, setUploadTags] = useState('');
    const [uploadLink, setUploadLink] = useState('');
    const [uploadGithub, setUploadGithub] = useState('');
    const [uploadFile, setUploadFile] = useState<File | null>(null);
    const [uploadPreview, setUploadPreview] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const fileInputRef = useRef<HTMLInputElement>(null);

    const showToast = (msg: string) => {
        setToastMessage(msg);
        setTimeout(() => setToastMessage(null), 3500);
    };

    const loadData = async () => {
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
                    bio: user.bio || 'Peserta program Digital Talent SMK Telkom Sidoarjo.',
                    avatar: user.foto_profil || user.avatar || ''
                });

                // Load saved skills from localStorage
                if (typeof window !== 'undefined') {
                    const savedSkills = localStorage.getItem(SKILLS_STORAGE_KEY);
                    if (savedSkills) {
                        try {
                            const parsed = JSON.parse(savedSkills);
                            if (Array.isArray(parsed) && parsed.length > 0) {
                                setSkills(parsed);
                            }
                        } catch {
                            // ignore parse error
                        }
                    }
                }

                // Filter projects belonging to this student
                const userProjects = (allProjects || []).filter(p =>
                    String(p.studentId) === String(user.id) ||
                    String(p.student).toLowerCase() === String(user.nama_lengkap || user.name).toLowerCase()
                );
                setProjects(userProjects);
            } else {
                setProjects(allProjects || []);
            }
        } catch {
            setProjects([]);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, []);

    const handleSaveBio = async () => {
        setIsEditingBio(false);
        try {
            await authService.updateProfile({
                name: profile.name,
                nama_lengkap: profile.name,
                bio: profile.bio,
            });
            showToast('Bio profil berhasil diperbarui.');
        } catch {
            showToast('Gagal memperbarui bio profil.');
        }
    };

    const handleAddSkill = (skill: string) => {
        const trimmed = skill.trim();
        if (trimmed && !skills.includes(trimmed)) {
            const updated = [...skills, trimmed];
            setSkills(updated);
            if (typeof window !== 'undefined') {
                localStorage.setItem(SKILLS_STORAGE_KEY, JSON.stringify(updated));
            }
        }
        setCustomSkillInput('');
        setShowSkillModal(false);
    };

    const handleRemoveSkill = (skillToRemove: string) => {
        const updated = skills.filter(s => s !== skillToRemove);
        setSkills(updated);
        if (typeof window !== 'undefined') {
            localStorage.setItem(SKILLS_STORAGE_KEY, JSON.stringify(updated));
        }
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            if (file.size > 5 * 1024 * 1024) {
                showToast('Ukuran berkas thumbnail maksimal 5 MB.');
                return;
            }
            setUploadFile(file);
            setUploadPreview(URL.createObjectURL(file));
        }
    };

    const resetUploadForm = () => {
        setUploadTitle('');
        setUploadDescription('');
        setUploadTags('');
        setUploadLink('');
        setUploadGithub('');
        setUploadFile(null);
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
        setEditingProject(project);
        setUploadTitle(project.title);
        setUploadDescription(project.description || '');
        setUploadTags(project.tags ? project.tags.join(', ') : '');
        setUploadLink(project.links?.link_karya || project.links?.demo || '');
        setUploadGithub(project.links?.github || '');
        setUploadFile(null);
        setUploadPreview(project.image || null);
        setShowUploadModal(true);
    };

    const handleSubmitProject = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!uploadTitle.trim()) {
            showToast('Judul karya wajib diisi.');
            return;
        }
        if (!editingProject && !uploadFile) {
            showToast('Silakan pilih berkas foto / tangkapan layar thumbnail karya.');
            return;
        }

        const formData = new FormData();
        formData.append('judul_karya', uploadTitle.trim());
        if (uploadDescription.trim()) {
            formData.append('deskripsi', uploadDescription.trim());
        }
        if (uploadFile) {
            formData.append('gambar_thumbnail', uploadFile);
        }

        const primaryLink = uploadLink.trim() || uploadGithub.trim();
        if (primaryLink) {
            formData.append('link_karya', primaryLink);
        }
        if (uploadTags.trim()) {
            formData.append('teknologi_digunakan', uploadTags.trim());
        }

        setIsSubmitting(true);
        try {
            if (editingProject) {
                await galleryService.update(editingProject.id, formData);
                showToast('Karya portofolio berhasil diperbarui.');
            } else {
                await galleryService.create(formData);
                showToast('Karya portofolio berhasil dipublikasikan.');
                (async () => {
                    const confetti = (await import('canvas-confetti')).default;
                    confetti({ particleCount: 80, spread: 60, origin: { y: 0.6 } });
                })();
            }
            resetUploadForm();
            await loadData();
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : '';
            showToast(msg || (editingProject ? 'Gagal memperbarui karya portofolio.' : 'Gagal menyimpan karya portofolio.'));
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDeleteProject = async (id: string | number) => {
        setIsDeleting(true);
        try {
            await galleryService.delete(id);
            showToast('Karya berhasil dihapus dari portofolio.');
            setProjects(prev => prev.filter(p => p.id !== id && p.id_portofolio !== id));
            if (selectedProject && (selectedProject.id === id || selectedProject.id_portofolio === id)) {
                setSelectedProject(null);
            }
            setProjectToDelete(null);
        } catch (err: unknown) {
            showToast((err instanceof Error ? err.message : '') || 'Gagal menghapus karya.');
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
            {toastMessage && (
                <div className="fixed bottom-5 right-5 z-50 bg-neutral-900 text-white text-xs font-semibold px-4 py-2.5 rounded-none shadow-xl border border-neutral-700 animate-in fade-in duration-200 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>{toastMessage}</span>
                </div>
            )}

            {/* Mobile Native Header with Back Button (Hanya untuk siswa) */}
            {userRole === 'student' && (
                <div className="flex sm:hidden items-center justify-between min-h-[44px] gap-2 pb-2 border-b border-neutral-200/80">
                    <Link
                        href="/"
                        className="w-9 h-9 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-700 flex items-center justify-center transition-colors active:scale-95 shrink-0 cursor-pointer"
                        title="Kembali ke Dashboard"
                    >
                        <ArrowLeft className="w-4.5 h-4.5" />
                    </Link>

                    <div className="flex-1 min-w-0 text-center">
                        <h1 className="text-base font-extrabold text-neutral-900 tracking-tight truncate">
                            Portofolio Saya
                        </h1>
                        <p className="text-[11px] font-medium text-neutral-500 font-mono truncate">
                            {currentUser?.class || 'XI DTP 2'} • SMK Telkom Sidoarjo
                        </p>
                    </div>

                    <div className="w-9 h-9 shrink-0" />
                </div>
            )}

            {/* Profile Header (Desktop & Mobile) - Full Width Edge-to-Edge */}
            <div className="-mx-3.5 sm:-mx-6 lg:-mx-7 2xl:-mx-9 px-3.5 sm:px-6 lg:px-7 2xl:px-9 pt-2 sm:pt-4 pb-4 border-b border-neutral-200/80 space-y-4">
                {/* Desktop Profile Header */}
                <div className="hidden sm:flex items-start gap-8 md:gap-10">
                    {/* Foto Profil Bersih Tanpa Border Warna-Warni */}
                    <div className="shrink-0 relative">
                        <div className="w-28 h-28 md:w-32 md:h-32 rounded-full overflow-hidden bg-neutral-100 border border-neutral-200/90 shadow-2xs relative">
                            <Image
                                src={getSafeAvatarUrl(profile.avatar, profile.name)}
                                alt={profile.name}
                                fill
                                className="object-cover"
                            />
                        </div>
                    </div>

                    {/* Informasi Profil & Tombol Aksi */}
                    <div className="flex-1 min-w-0 space-y-3.5">
                        {/* Baris 1: Nama di Kiri, Tombol Aksi di Kanan */}
                        <div className="flex items-start justify-between gap-4">
                            <div>
                                <h1 className="text-xl md:text-2xl font-bold text-neutral-900 tracking-tight truncate">
                                    {profile.name}
                                </h1>

                                {/* Teks Kelas & Bidang Keahlian di Bawah Nama (Bukan di Samping Nama) */}
                                <div className="flex items-center gap-2 mt-1 flex-wrap">
                                    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-none bg-neutral-100 text-neutral-700 border border-neutral-200">
                                        {currentUser?.class || 'XI DTP 2'}
                                    </span>
                                    {(currentUser?.subject || currentUser?.bidang_kompetensi?.nama_bidang || currentUser?.bidang?.nama_bidang) && (
                                        <span className="text-xs font-medium px-2.5 py-0.5 rounded-none bg-neutral-100 text-neutral-800 border border-neutral-200">
                                            {currentUser?.subject || currentUser?.bidang_kompetensi?.nama_bidang || currentUser?.bidang?.nama_bidang}
                                        </span>
                                    )}
                                </div>
                            </div>

                            {/* Tombol Edit Bio & Tambah Karya Diberikan Rounded */}
                            <div className="flex items-center gap-2 shrink-0">
                                <button
                                    type="button"
                                    onClick={() => setIsEditingBio(!isEditingBio)}
                                    className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-neutral-100 hover:bg-neutral-200 text-neutral-800 border border-neutral-200/80 transition-colors cursor-pointer"
                                >
                                    {isEditingBio ? 'Batal Edit' : 'Edit Bio'}
                                </button>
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

                        {/* Baris 3: Bio & Daftar Keahlian */}
                        <div className="space-y-1.5">
                            <p className="text-xs font-bold text-neutral-900">
                                {currentUser?.nama_lengkap || profile.name}
                            </p>
                            {isEditingBio ? (
                                <div className="space-y-2 pt-1 max-w-lg">
                                    <textarea
                                        rows={2}
                                        maxLength={160}
                                        value={profile.bio}
                                        onChange={e => setProfile(prev => ({ ...prev, bio: e.target.value }))}
                                        className="w-full p-2.5 rounded-xl border border-neutral-300 text-xs text-neutral-900 bg-white focus:border-[#D6001C] focus:outline-none resize-none"
                                        placeholder="Tulis bio singkat profil..."
                                    />
                                    <div className="flex items-center gap-2 justify-end">
                                        <button
                                            type="button"
                                            onClick={() => setIsEditingBio(false)}
                                            className="px-3 py-1 rounded-xl text-xs text-neutral-600 hover:text-neutral-900 cursor-pointer"
                                        >
                                            Batal
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleSaveBio}
                                            className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-semibold cursor-pointer"
                                        >
                                            <Save className="w-3 h-3" />
                                            <span>Simpan Bio</span>
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <p className="text-xs text-neutral-600 leading-relaxed max-w-2xl">
                                    {profile.bio || 'Peserta program Digital Talent SMK Telkom Sidoarjo.'}
                                </p>
                            )}

                            {/* Daftar Keahlian Ringkas */}
                            <div className="flex items-center gap-1.5 flex-wrap pt-1">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 mr-1">
                                    Keahlian:
                                </span>
                                {skills.map(s => (
                                    <span
                                        key={s}
                                        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-none text-[11px] font-medium bg-neutral-100 text-neutral-800 border border-neutral-200"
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
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-none text-[11px] font-semibold bg-neutral-100 hover:bg-neutral-200 text-neutral-700 border border-dashed border-neutral-300 transition-colors cursor-pointer"
                                >
                                    <Plus className="w-3 h-3" />
                                    <span>Tambah Keahlian</span>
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
                            <Image
                                src={getSafeAvatarUrl(profile.avatar, profile.name)}
                                alt={profile.name}
                                fill
                                className="object-cover"
                            />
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

                        {/* Kelas & Bidang Keahlian di Bawah Nama */}
                        <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-none bg-neutral-100 text-neutral-700 border border-neutral-200">
                                {currentUser?.class || 'XI DTP 2'}
                            </span>
                            {(currentUser?.subject || currentUser?.bidang_kompetensi?.nama_bidang || currentUser?.bidang?.nama_bidang) && (
                                <span className="text-[10px] font-medium px-2 py-0.5 rounded-none bg-neutral-100 text-neutral-800 border border-neutral-200">
                                    {currentUser?.subject || currentUser?.bidang_kompetensi?.nama_bidang || currentUser?.bidang?.nama_bidang}
                                </span>
                            )}
                        </div>

                        {isEditingBio ? (
                            <div className="space-y-2 pt-1">
                                <textarea
                                    rows={2}
                                    maxLength={160}
                                    value={profile.bio}
                                    onChange={e => setProfile(prev => ({ ...prev, bio: e.target.value }))}
                                    className="w-full p-2.5 rounded-xl border border-neutral-300 text-xs text-neutral-900 bg-white focus:border-[#D6001C] focus:outline-none resize-none"
                                    placeholder="Tulis bio singkat profil..."
                                />
                                <div className="flex items-center gap-2 justify-end">
                                    <button
                                        type="button"
                                        onClick={() => setIsEditingBio(false)}
                                        className="px-3 py-1 rounded-xl text-xs text-neutral-600 hover:text-neutral-900"
                                    >
                                        Batal
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleSaveBio}
                                        className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-neutral-900 text-white text-xs font-semibold"
                                    >
                                        <Save className="w-3 h-3" />
                                        <span>Simpan</span>
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <p className="text-xs text-neutral-600 leading-relaxed pt-0.5">
                                {profile.bio || 'Peserta program Digital Talent SMK Telkom Sidoarjo.'}
                            </p>
                        )}

                        {/* Keahlian Siswa di Mobile */}
                        <div className="flex items-center gap-1 flex-wrap pt-1">
                            {skills.map(s => (
                                <span
                                    key={s}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-none text-[10px] font-medium bg-neutral-100 text-neutral-700 border border-neutral-200"
                                >
                                    <span>{s}</span>
                                    <button
                                        type="button"
                                        onClick={() => handleRemoveSkill(s)}
                                        className="text-neutral-400 hover:text-red-600 cursor-pointer"
                                    >
                                        <X className="w-2.5 h-2.5" />
                                    </button>
                                </span>
                            ))}
                            <button
                                type="button"
                                onClick={() => setShowSkillModal(true)}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-none text-[10px] font-semibold bg-neutral-100 text-neutral-700 border border-dashed border-neutral-300"
                            >
                                <Plus className="w-2.5 h-2.5" />
                                <span>Tambah</span>
                            </button>
                        </div>
                    </div>

                    {/* Tombol Aksi Mobile Diberikan Rounded */}
                    <div className="flex items-center gap-2 pt-1">
                        <button
                            type="button"
                            onClick={() => setIsEditingBio(!isEditingBio)}
                            className="flex-1 h-8 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-900 font-semibold text-xs transition-colors flex items-center justify-center cursor-pointer border border-neutral-200"
                        >
                            {isEditingBio ? 'Tutup Edit' : 'Edit Profil'}
                        </button>
                        <button
                            type="button"
                            onClick={() => setShowUploadModal(true)}
                            className="flex-1 h-8 rounded-xl bg-[#D6001C] hover:bg-[#A30015] text-white font-bold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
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
                        className="bg-white rounded-none max-w-4xl w-full max-h-[92vh] sm:max-h-[85vh] overflow-hidden shadow-2xl flex flex-col md:flex-row border border-neutral-800/20"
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
                                            <Image
                                                src={getSafeAvatarUrl(profile.avatar, profile.name)}
                                                alt={profile.name}
                                                fill
                                                className="object-cover"
                                            />
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-xs font-bold text-neutral-900 truncate">{profile.name}</p>
                                            <p className="text-[10px] text-neutral-500 font-mono">{currentUser?.class || 'XI DTP 2'}</p>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setSelectedProject(null)}
                                        className="p-1 rounded-none text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 transition-colors cursor-pointer"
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
                                                    className="px-2.5 py-0.5 rounded-none text-[11px] font-mono font-semibold bg-neutral-100 text-neutral-700"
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
                                        {(selectedProject.links?.demo || selectedProject.links?.link_karya) && (
                                            <a
                                                href={selectedProject.links.demo || selectedProject.links.link_karya}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center justify-between px-3 py-2 rounded-none bg-neutral-50 hover:bg-neutral-100 border border-neutral-200/80 text-xs font-semibold text-neutral-800 transition-colors"
                                            >
                                                <span className="inline-flex items-center gap-2">
                                                    <ExternalLink className="w-3.5 h-3.5 text-[#D6001C]" />
                                                    <span>Live Demo / Berkas Portofolio</span>
                                                </span>
                                                <ExternalLink className="w-3 h-3 text-neutral-400" />
                                            </a>
                                        )}
                                        {selectedProject.links?.github && (
                                            <a
                                                href={selectedProject.links.github}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center justify-between px-3 py-2 rounded-none bg-neutral-50 hover:bg-neutral-100 border border-neutral-200/80 text-xs font-semibold text-neutral-800 transition-colors"
                                            >
                                                <span className="inline-flex items-center gap-2">
                                                    <Github className="w-3.5 h-3.5 text-neutral-900" />
                                                    <span>Repositori GitHub</span>
                                                </span>
                                                <ExternalLink className="w-3 h-3 text-neutral-400" />
                                            </a>
                                        )}
                                        {selectedProject.links?.figma && (
                                            <a
                                                href={selectedProject.links.figma}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center justify-between px-3 py-2 rounded-none bg-neutral-50 hover:bg-neutral-100 border border-neutral-200/80 text-xs font-semibold text-neutral-800 transition-colors"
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
                                            if (typeof navigator !== 'undefined' && navigator.clipboard) {
                                                navigator.clipboard.writeText(window.location.href);
                                                showToast('Tautan karya berhasil disalin.');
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
                                        className="h-9 px-3 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 text-xs font-bold transition-colors cursor-pointer"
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
                    className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-2xs animate-in fade-in duration-200"
                    onClick={(e) => {
                        if (e.target === e.currentTarget && !isSubmitting) resetUploadForm();
                    }}
                >
                    <div
                        className="bg-white rounded-none max-w-lg w-full p-4 sm:p-6 shadow-2xl border border-neutral-200 max-h-[92vh] overflow-y-auto"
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
                                        ? 'Perbarui rincian atau thumbnail karya portofolio Anda'
                                        : 'Karya ini akan tampil di etalase profil portofolio Anda'}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={resetUploadForm}
                                disabled={isSubmitting}
                                className="text-neutral-400 hover:text-neutral-700 p-1 rounded-none cursor-pointer"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <form onSubmit={handleSubmitProject} className="space-y-3.5 text-xs">
                            {/* Judul Project */}
                            <div>
                                <label className="block font-semibold text-neutral-700 mb-1">
                                    Judul Karya / Proyek <span className="text-[#D6001C]">*</span>
                                </label>
                                <input
                                    type="text"
                                    required
                                    maxLength={150}
                                    placeholder="Contoh: Instalasi Kabel Drop Core FTTH & Terminasi OTB"
                                    value={uploadTitle}
                                    onChange={e => setUploadTitle(e.target.value)}
                                    className="w-full h-9 px-3 bg-white border border-neutral-200 rounded-none text-neutral-900 focus:border-[#D6001C] focus:outline-none transition-colors"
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
                                    className="w-full p-3 bg-white border border-neutral-200 rounded-none text-neutral-900 focus:border-[#D6001C] focus:outline-none resize-none transition-colors"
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
                                    <div className="flex items-center justify-between p-3 border border-neutral-200 rounded-none bg-neutral-50/80">
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className="w-12 h-12 rounded-none overflow-hidden bg-neutral-200 shrink-0 relative border border-neutral-200">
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
                                                className="px-2.5 py-1 text-[11px] font-semibold text-neutral-700 bg-white border border-neutral-200 rounded-none hover:bg-neutral-100 transition-colors cursor-pointer"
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
                                                className="p-1.5 text-neutral-400 hover:text-red-600 rounded-none hover:bg-red-50 transition-colors cursor-pointer"
                                                title="Hapus gambar"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <div
                                        onClick={() => fileInputRef.current?.click()}
                                        className="border-2 border-dashed border-neutral-200 hover:border-neutral-400 rounded-none p-5 text-center cursor-pointer transition-all bg-neutral-50/50 hover:bg-neutral-50 group"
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
                                        type="url"
                                        placeholder="https://drive.google.com/... atau tautan..."
                                        value={uploadLink}
                                        onChange={e => setUploadLink(e.target.value)}
                                        className="w-full h-8.5 px-3 bg-white border border-neutral-200 rounded-none text-neutral-900 focus:border-[#D6001C] focus:outline-none transition-colors"
                                    />
                                </div>
                                <div>
                                    <label className="block font-semibold text-neutral-700 mb-1">
                                        Tautan GitHub (Opsional)
                                    </label>
                                    <input
                                        type="url"
                                        placeholder="https://github.com/..."
                                        value={uploadGithub}
                                        onChange={e => setUploadGithub(e.target.value)}
                                        className="w-full h-8.5 px-3 bg-white border border-neutral-200 rounded-none text-neutral-900 focus:border-[#D6001C] focus:outline-none transition-colors"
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
                                    placeholder="Contoh: OTDR, Fusion Splicer, OTB, MikroTik"
                                    value={uploadTags}
                                    onChange={e => setUploadTags(e.target.value)}
                                    className="w-full h-8.5 px-3 bg-white border border-neutral-200 rounded-none text-neutral-900 focus:border-[#D6001C] focus:outline-none transition-colors"
                                />
                            </div>

                            {/* Tombol Aksi */}
                            <div className="pt-2 flex items-center justify-end gap-2 border-t border-neutral-100">
                                <button
                                    type="button"
                                    onClick={resetUploadForm}
                                    disabled={isSubmitting}
                                    className="h-8.5 px-3.5 text-neutral-600 font-semibold hover:bg-neutral-100 rounded-none cursor-pointer"
                                >
                                    Batal
                                </button>
                                <button
                                    type="submit"
                                    disabled={isSubmitting}
                                    className="inline-flex items-center gap-1.5 h-8.5 px-4 bg-[#D6001C] hover:bg-[#A30015] active:scale-[0.98] text-white font-semibold rounded-none shadow-2xs transition-all cursor-pointer disabled:opacity-50"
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
                    <div className="bg-white rounded-none max-w-sm w-full p-5 shadow-2xl border border-neutral-200 space-y-4">
                        <div className="flex items-center justify-between pb-2 border-b border-neutral-100">
                            <h3 className="font-bold text-xs sm:text-sm text-neutral-900">
                                Tambah Keahlian Teknis
                            </h3>
                            <button
                                type="button"
                                onClick={() => setShowSkillModal(false)}
                                className="text-neutral-400 hover:text-neutral-600 p-0.5 rounded-none cursor-pointer"
                            >
                                <X className="h-3.5 w-3.5" />
                            </button>
                        </div>

                        <div className="flex gap-1.5">
                            <input
                                type="text"
                                placeholder="Tulis keahlian kustom..."
                                value={customSkillInput}
                                onChange={e => setCustomSkillInput(e.target.value)}
                                onKeyDown={e => e.key === 'Enter' && customSkillInput.trim() && handleAddSkill(customSkillInput)}
                                className="flex-1 h-8.5 px-3 text-xs bg-white border border-neutral-200 rounded-none focus:border-[#D6001C] focus:outline-none text-neutral-900"
                            />
                            <button
                                type="button"
                                onClick={() => customSkillInput.trim() && handleAddSkill(customSkillInput)}
                                className="px-3 h-8.5 bg-neutral-900 hover:bg-neutral-800 text-white rounded-none text-xs font-semibold cursor-pointer shrink-0"
                            >
                                Tambah
                            </button>
                        </div>

                        <div>
                            <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider mb-2">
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
                                                "px-2.5 py-1 rounded-none text-[11px] font-semibold border transition-all cursor-pointer",
                                                isAlreadyAdded
                                                    ? "bg-neutral-100 text-neutral-400 border-neutral-100 cursor-not-allowed"
                                                    : "bg-white text-neutral-700 border-neutral-200 hover:border-neutral-900 hover:text-neutral-900 shadow-2xs"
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
                        className="bg-white rounded-none shadow-xl max-w-sm w-full p-5 border border-neutral-200/90 space-y-3.5 animate-in zoom-in-95 duration-150 cursor-default"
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
                                className="p-1 text-neutral-400 hover:text-neutral-700 rounded-none hover:bg-neutral-100 transition-colors cursor-pointer"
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
