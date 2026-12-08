'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowLeft, Github, Figma, ExternalLink, Heart, Loader2, ImageIcon } from 'lucide-react';
import { studentService } from '@/services/studentService';
import { galleryService } from '@/services/galleryService';
import { Student, Project } from '@/types';
import { getSafeAvatarUrl, getSafeImageUrl } from '@/utils/imageHelper';
import { getSafeExternalUrl } from '@/utils/urlHelper';

export default function PortfolioPublicPage() {
    const params = useParams();
    const id = params.id as string;

    const [student, setStudent] = useState<Student | null>(null);
    const [projects, setProjects] = useState<Project[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        let isMounted = true;
        if (id) {
            Promise.all([
                studentService.getById(id),
                galleryService.getAll(),
            ]).then(([sData, allProjects]) => {
                if (isMounted) {
                    setStudent(sData);
                    const userProjects = (allProjects || []).filter(p => String(p.studentId) === String(id));
                    setProjects(userProjects);
                    setIsLoading(false);
                }
            });
        }
        return () => { isMounted = false; };
    }, [id]);

    if (isLoading) {
        return (
            <div className="w-full max-w-[1680px] mx-auto py-24 flex flex-col items-center justify-center gap-2">
                <Loader2 className="w-6 h-6 text-[#D6001C] animate-spin" />
                <p className="text-xs text-neutral-500 font-medium">Memuat portofolio publik siswa...</p>
            </div>
        );
    }

    if (!student) {
        return (
            <div className="w-full max-w-[1680px] mx-auto py-20 text-center space-y-3">
                <h2 className="text-base font-bold text-neutral-900">Portofolio Tidak Ditemukan</h2>
                <p className="text-xs text-neutral-500">Data portofolio siswa ini tidak ditemukan atau belum dipublikasikan.</p>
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

    return (
        <div className="w-full max-w-[1680px] mx-auto space-y-4 pb-16">
            <Link
                href="/gallery"
                className="inline-flex items-center gap-1.5 text-xs text-neutral-500 hover:text-neutral-900 font-medium transition-colors cursor-pointer"
            >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Kembali ke Galeri Karya</span>
            </Link>

            {/* Profile Header: Flat & Seamless */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1 pb-4 border-b border-neutral-200/80">
                <div className="flex items-start sm:items-center gap-3.5 sm:gap-4 min-w-0">
                    <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full overflow-hidden bg-neutral-100 border border-neutral-200/90 shadow-2xs shrink-0 relative">
                        <Image
                            src={getSafeAvatarUrl(student.foto_profil || student.avatar, student.name)}
                            alt={student.name}
                            fill
                            className="object-cover"
                        />
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap mb-0.5">
                            <h1 className="text-xl sm:text-2xl font-extrabold text-neutral-900 tracking-tight truncate">
                                {student.name}
                            </h1>
                            <span className="text-[10px] sm:text-[11px] font-semibold font-mono px-2 py-0.5 rounded-full bg-white border border-neutral-200/90 text-neutral-700 shadow-2xs">
                                {student.class || 'XI DTP'}
                            </span>
                            {student.subject && (
                                <span className="inline-flex items-center gap-1.5 text-[10px] sm:text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white border border-neutral-200/90 text-neutral-700 shadow-2xs">
                                    <span className="w-1.5 h-1.5 rounded-full bg-[#D6001C] shrink-0" />
                                    <span>{student.subject}</span>
                                </span>
                            )}
                        </div>
                        <p className="text-xs text-neutral-500 line-clamp-1 max-w-xl">
                            Peserta program Digital Talent SMK Telkom Sidoarjo peminatan {student.subject || 'Telekomunikasi & Informatika'}.
                        </p>
                    </div>
                </div>

                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-neutral-200/90 text-xs font-semibold text-neutral-800 shadow-2xs shrink-0">
                    <span className="font-bold font-mono">{projects.length}</span>
                    <span className="text-neutral-500 font-medium">Karya Terbit</span>
                </div>
            </div>

            {/* Projects Grid */}
            <div className="pt-2">
                <h2 className="text-sm sm:text-base font-bold text-neutral-900 mb-3">
                    Showcase Karya Siswa ({projects.length})
                </h2>

                {projects.length === 0 ? (
                    <div className="text-center py-16 border border-dashed border-neutral-200 rounded-xl bg-white space-y-2">
                        <ImageIcon className="h-9 w-9 text-neutral-300 mx-auto" />
                        <h4 className="text-xs font-bold text-neutral-700">Belum ada karya yang dipublikasikan</h4>
                        <p className="text-[11px] text-neutral-400">Siswa ini belum mengunggah karya ke portofolio showcase.</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
                        {projects.map((project) => {
                            const imgUrl = getSafeImageUrl(project.image);
                            const hasImage = !!imgUrl && imgUrl.trim().length > 0;

                            return (
                                <div
                                    key={project.id}
                                    className="bg-white rounded-2xl border border-neutral-200/90 shadow-2xs hover:border-neutral-300 transition-all flex flex-col justify-between overflow-hidden group"
                                >
                                    <div>
                                        <div className="relative aspect-video w-full overflow-hidden bg-neutral-100 border-b border-neutral-100">
                                            {hasImage ? (
                                                <Image
                                                    src={imgUrl}
                                                    alt={project.title}
                                                    fill
                                                    sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                                                    className="object-cover group-hover:scale-[1.02] transition-transform duration-300"
                                                />
                                            ) : (
                                                <div className="w-full h-full flex flex-col items-center justify-center text-neutral-400 gap-1">
                                                    <ImageIcon className="w-6 h-6 stroke-1" />
                                                    <span className="text-[10px] font-mono">Dokumentasi Karya</span>
                                                </div>
                                            )}
                                        </div>

                                        <div className="p-3.5 sm:p-4 space-y-1.5">
                                            {project.tags && project.tags.length > 0 && (
                                                <div className="flex flex-wrap gap-1">
                                                    {project.tags.slice(0, 3).map(tag => (
                                                        <span key={tag} className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-neutral-100 text-neutral-600">
                                                            {tag}
                                                        </span>
                                                    ))}
                                                    {project.tags.length > 3 && (
                                                        <span className="px-1.5 py-0.5 rounded text-[10px] font-mono text-neutral-400 bg-neutral-50">
                                                            +{project.tags.length - 3}
                                                        </span>
                                                    )}
                                                </div>
                                            )}

                                            <h3 className="font-bold text-neutral-900 text-xs sm:text-sm truncate">
                                                {project.title}
                                            </h3>

                                            {project.description && (
                                                <p className="text-[11px] sm:text-xs text-neutral-500 line-clamp-2 leading-relaxed">
                                                    {project.description}
                                                </p>
                                            )}
                                        </div>
                                    </div>

                                    <div className="px-3.5 sm:px-4 pb-3.5 pt-2 border-t border-neutral-100 flex items-center justify-between text-xs text-neutral-400">
                                        <div className="inline-flex items-center gap-1 text-[11px] font-mono text-neutral-500">
                                            <Heart className="w-3.5 h-3.5 text-[#D6001C] fill-[#D6001C]" />
                                            <span>{project.likes || 0}</span>
                                        </div>

                                        <div className="flex items-center gap-1">
                                            {getSafeExternalUrl(project.links?.github) && (
                                                <a
                                                    href={getSafeExternalUrl(project.links?.github)!}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="p-1 hover:text-neutral-900 transition-colors"
                                                    title="GitHub"
                                                >
                                                    <Github className="w-3.5 h-3.5" />
                                                </a>
                                            )}
                                            {getSafeExternalUrl(project.links?.figma) && (
                                                <a
                                                    href={getSafeExternalUrl(project.links?.figma)!}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="p-1 hover:text-neutral-900 transition-colors"
                                                    title="Figma"
                                                >
                                                    <Figma className="w-3.5 h-3.5" />
                                                </a>
                                            )}
                                            {getSafeExternalUrl(project.links?.demo || project.links?.link_karya) && (
                                                <a
                                                    href={getSafeExternalUrl(project.links?.demo || project.links?.link_karya)!}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="p-1 hover:text-[#D6001C] transition-colors"
                                                    title="Live Demo"
                                                >
                                                    <ExternalLink className="w-3.5 h-3.5" />
                                                </a>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}
