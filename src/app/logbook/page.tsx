'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
    CheckCircle2,
    AlertCircle,
    Link2,
    Edit3,
    ArrowLeft,
    Check,
    Search,
    Loader2,
    CalendarClock,
    RotateCcw,
    X,
    ChevronDown,
    ChevronUp,
    Camera,
    Mic,
    MicOff,
    Copy,
    ImageIcon,
    FileText,
    Download,
    Eye,
    Trash2,
    UploadCloud,
    ArrowUpRight
} from 'lucide-react';
import { logbookService, LogbookEntryDTO } from '@/services/logbookService';
import { materialService } from '@/services/materialService';
import { authStorage, getStorageUrl } from '@/services/apiClient';
import { Material, AppUserDTO } from '@/types';

interface SpeechRecognitionAlternativeLike {
    transcript: string;
}

interface SpeechRecognitionResultLike {
    0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
    results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstance {
    lang: string;
    continuous: boolean;
    interimResults: boolean;
    onstart: (() => void) | null;
    onresult: ((event: SpeechRecognitionEventLike) => void) | null;
    onerror: (() => void) | null;
    onend: (() => void) | null;
    start: () => void;
    stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

type WindowWithSpeech = Window & {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
};

// Pemicu topik cepat praktikum siswa DTP
const TOPIC_CHIPS = [
    'Lab Jaringan',
    'Troubleshooting',
    'Konfigurasi Cisco',
    'Fiber Optik',
    'Pengukuran OTDR',
    'Koding & Skrip'
];

// Helper kompresi gambar foto dokumentasi lab langsung di sisi klien
function compressImageFile(file: File, maxWidth = 1200, quality = 0.75): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new window.Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                let width = img.width;
                let height = img.height;
                if (width > maxWidth) {
                    height = Math.round((height * maxWidth) / width);
                    width = maxWidth;
                }
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                if (!ctx) {
                    resolve(e.target?.result as string);
                    return;
                }
                ctx.drawImage(img, 0, 0, width, height);
                resolve(canvas.toDataURL('image/jpeg', quality));
            };
            img.onerror = () => resolve(e.target?.result as string);
            img.src = e.target?.result as string;
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

// Detektor platform atau jenis berkas bukti karya
function getArtifactMeta(url?: string | null) {
    if (!url) return null;
    const lower = url.toLowerCase();

    if (lower.startsWith('data:image/') || lower.includes('/storage/') || /\.(jpg|jpeg|png|webp|gif)($|\?)/i.test(lower)) {
        return { label: 'Foto Praktik Lab', isPhoto: true, color: 'bg-emerald-50 text-emerald-800 border-emerald-300' };
    }
    if (lower.includes('github.com')) {
        return { label: 'GitHub Repo', isRepo: true, color: 'bg-neutral-900 text-white border-neutral-800' };
    }
    if (lower.includes('figma.com')) {
        return { label: 'Figma Project', color: 'bg-purple-50 text-purple-700 border-purple-200' };
    }
    if (lower.includes('drive.google.com') || lower.includes('docs.google.com')) {
        return { label: 'Google Drive', color: 'bg-blue-50 text-blue-700 border-blue-200' };
    }
    if (lower.includes('gitlab.com')) {
        return { label: 'GitLab Repo', color: 'bg-amber-50 text-amber-700 border-amber-200' };
    }
    if (lower.includes('youtube.com') || lower.includes('youtu.be')) {
        return { label: 'Video Demo', color: 'bg-red-50 text-[#D6001C] border-red-200' };
    }
    return { label: 'Tautan Portofolio', color: 'bg-neutral-100 text-neutral-700 border-neutral-200' };
}

// Parsing teks refleksi terstruktur (Capaian & Kendala)
function parseStructuredReflection(text?: string | null): { capaian: string; kendala: string } {
    if (!text) return { capaian: '', kendala: '' };
    const capaianMatch = text.match(/\[Capaian\]\s*([\s\S]*?)(?=\[Kendala(?:\s*&\s*Diskusi)?\]|$)/i);
    const kendalaMatch = text.match(/\[Kendala(?:\s*&\s*Diskusi)?\]\s*([\s\S]*$)/i);

    if (capaianMatch || kendalaMatch) {
        return {
            capaian: (capaianMatch ? capaianMatch[1] : '').trim(),
            kendala: (kendalaMatch ? kendalaMatch[1] : '').trim(),
        };
    }
    return { capaian: text.trim(), kendala: '' };
}

export default function DailyWorkbenchPage() {
    const [user, setUser] = useState<(AppUserDTO & { siswa?: { bidang_id?: string | null }; bidang?: { nama_bidang?: string } }) | null>(null);
    const [logbooks, setLogbooks] = useState<LogbookEntryDTO[]>([]);
    const [materials, setMaterials] = useState<Material[]>([]);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

    // Jadwal Sesi Siswa: 'Rabu' atau 'Kamis'
    const [scheduleDay, setScheduleDay] = useState<'Rabu' | 'Kamis'>('Rabu');

    // Mode Mobile: Switch antara "Sesi Hari Ini" (Workbench) vs "Arsip Semester" (History)
    const [mobileTab, setMobileTab] = useState<'today' | 'archive'>('today');

    // Mode Edit Logbook Hari Ini
    const [isEditing, setIsEditing] = useState(false);

    // Form State Mikro Terstruktur
    const [statusCapaian, setStatusCapaian] = useState<'hijau' | 'kuning' | 'merah'>('hijau');
    const [capaianPraktik, setCapaianPraktik] = useState('');
    const [kendalaPraktik, setKendalaPraktik] = useState('');

    // Mode Input Bukti: 'url' (Tautan) atau 'photo' (Jepret Kamera / Galeri)
    const [buktiType, setBuktiType] = useState<'url' | 'photo'>('url');
    const [linkBuktiKarya, setLinkBuktiKarya] = useState('');
    const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
    const [photoFileName, setPhotoFileName] = useState<string>('');
    const [isCompressingPhoto, setIsCompressingPhoto] = useState(false);

    // Voice-to-Text (Speech Recognition) State
    const [isListeningCapaian, setIsListeningCapaian] = useState(false);
    const [speechSupported, setSpeechSupported] = useState(false);
    const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

    // Draf & Modal State
    const [draftRestored, setDraftRestored] = useState(false);
    const [showResetConfirm, setShowResetConfirm] = useState(false);
    const [previewPhotoModal, setPreviewPhotoModal] = useState<string | null>(null);
    const [previewMaterialModal, setPreviewMaterialModal] = useState<Material | null>(null);

    // State Expand Riwayat di Mobile
    const [expandedIds, setExpandedIds] = useState<Record<string | number, boolean>>({});

    // Filter Riwayat Arsip
    const [filterStatus, setFilterStatus] = useState<'all' | 'hijau' | 'kuning' | 'merah'>('all');
    const [searchQuery, setSearchQuery] = useState('');

    const cameraInputRef = useRef<HTMLInputElement>(null);
    const galleryInputRef = useRef<HTMLInputElement>(null);

    // Konteks Hari & Tanggal Hari Ini (Disimulasikan ke hari Rabu untuk sesi KBM Internal)
    const today = useMemo(() => {
        const d = new Date();
        const currentDay = d.getDay();
        const diff = 3 - currentDay; // Menggeser hari aktif ke hari Rabu terdekat (e.g. Jumat -> Rabu)
        d.setDate(d.getDate() + diff);
        return d;
    }, []);
    const dayOfWeek = 3; // Selalu 3 (Rabu)
    const todayDateString = today.toLocaleDateString('sv-SE');
    const formattedToday = today.toLocaleDateString('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    });

    const targetDayNumber = scheduleDay === 'Rabu' ? 3 : 4;
    const isTodayActiveSession = dayOfWeek === targetDayNumber;

    const draftKey = `dtp_logbook_draft_${todayDateString}`;
    const offlinePendingKey = 'dtp_logbook_offline_pending';

    // Perhitungan Countdown Sesi KBM Berikutnya
    const nextSessionInfo = useMemo(() => {
        let diff = targetDayNumber - dayOfWeek;
        if (diff <= 0) diff += 7;

        const nextDate = new Date(today);
        nextDate.setDate(today.getDate() + diff);

        const dateIso = nextDate.toLocaleDateString('sv-SE');
        const dayName = scheduleDay;
        const formatted = nextDate.toLocaleDateString('id-ID', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
        });

        const label = diff === 1 ? `Besok (${dayName})` : `${dayName} (${diff} hari lagi)`;
        return {
            dateIso,
            formatted,
            daysLeft: diff,
            label,
            dayName,
        };
    }, [dayOfWeek, targetDayNumber, scheduleDay, today]);

    // Muat data terpadu (Logbook + Materi Pembelajaran)
    const fetchData = async () => {
        try {
            const [lbData, matData] = await Promise.all([
                logbookService.getAll().catch(() => []),
                materialService.getAll().catch(() => []),
            ]);
            setLogbooks(Array.isArray(lbData) ? lbData : []);
            setMaterials(Array.isArray(matData) ? matData : []);
        } catch {
            setLogbooks([]);
            setMaterials([]);
        }
    };

    // Deteksi Web Speech API
    useEffect(() => {
        if (typeof window !== 'undefined') {
            const w = window as WindowWithSpeech;
            const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
            if (SpeechRec) {
                setSpeechSupported(true);
            }
        }
    }, []);

    // Resiliensi Offline
    useEffect(() => {
        const handleOnline = async () => {
            if (typeof window === 'undefined') return;
            const pending = localStorage.getItem(offlinePendingKey);
            if (pending) {
                try {
                    const parsed = JSON.parse(pending);
                    setStatusMessage({
                        type: 'info',
                        text: 'Koneksi kembali normal. Menyinkronkan logbook tersimpan...',
                    });
                    await logbookService.store(parsed);
                    localStorage.removeItem(offlinePendingKey);
                    setStatusMessage({
                        type: 'success',
                        text: 'Logbook offline berhasil disinkronkan ke server.',
                    });
                    fetchData();
                } catch {
                    // Coba lagi berikutnya
                }
            }
        };

        window.addEventListener('online', handleOnline);
        return () => window.removeEventListener('online', handleOnline);
    }, []);

    // Inisialisasi awal
    useEffect(() => {
        let isMounted = true;
        const init = async () => {
            setLoading(true);
            const currentUser = authStorage.getUser();
            if (isMounted) setUser(currentUser);

            try {
                const [lbData, matData] = await Promise.all([
                    logbookService.getAll().catch(() => []),
                    materialService.getAll().catch(() => []),
                ]);
                if (isMounted) {
                    setLogbooks(Array.isArray(lbData) ? lbData : []);
                    setMaterials(Array.isArray(matData) ? matData : []);
                }
            } finally {
                if (isMounted) setLoading(false);
            }
        };

        init();
        return () => {
            isMounted = false;
        };
    }, []);

    // Materi Terfilter Sesuai Bidang Siswa
    const studentMaterials = useMemo(() => {
        const bidangId = user?.bidang_id || user?.siswa?.bidang_id;
        if (!bidangId) return materials;
        const filtered = materials.filter(m => m.bidang_id === bidangId);
        return filtered.length > 0 ? filtered : materials;
    }, [materials, user]);

    // Deteksi Otomatis Jadwal Siswa (Rabu / Kamis) Berdasarkan Profil dan Bidang
    useEffect(() => {
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem('dtp_student_schedule_day');
            if (saved === 'Rabu' || saved === 'Kamis') {
                setScheduleDay(saved);
                return;
            }
        }

        // Secara default aktifkan sesi Rabu (Internal)
        setScheduleDay('Rabu');
    }, [user, studentMaterials]);

    // Modul Materi Khusus Jalur Siswa (Siswa hanya melihat materi jalurnya sendiri)
    const trackMaterials = useMemo(() => {
        return studentMaterials.filter((m) => {
            if (scheduleDay === 'Rabu') {
                return m.dayOfWeek === 'Rabu' || m.type === 'Internal';
            }
            return m.dayOfWeek === 'Kamis' || m.type === 'Industrial';
        });
    }, [studentMaterials, scheduleDay]);

    // Modul Materi Sesi Hari Ini (Aktif jika hari ini adalah jadwal sesi siswa)
    const todayMaterial = useMemo(() => {
        if (!isTodayActiveSession) return null;
        return trackMaterials.find((m) => {
            const mDate = m.date || m.tanggal_sesi || '';
            return mDate.startsWith(todayDateString);
        }) || trackMaterials[0] || null;
    }, [trackMaterials, isTodayActiveSession, todayDateString]);

    // Modul Sesi Berikutnya Khusus untuk Jalur Ini (Persiapan Belajar Mandiri)
    const upcomingMaterialForTrack = useMemo(() => {
        const futureMaterials = trackMaterials.filter(m => {
            const mDate = m.date || m.tanggal_sesi || '';
            return mDate >= todayDateString;
        });

        if (futureMaterials.length > 0) return futureMaterials[0];
        return trackMaterials[0] || null;
    }, [trackMaterials, todayDateString]);

    // Identifikasi entri logbook hari ini
    const todayLogbook = useMemo(() => {
        return logbooks.find((lb) => {
            const rawDate = lb.tanggal_kegiatan || lb.tanggal || '';
            return rawDate.startsWith(todayDateString);
        }) || null;
    }, [logbooks, todayDateString]);

    // Pulihkan draf otomatis
    useEffect(() => {
        if (!todayLogbook && typeof window !== 'undefined') {
            try {
                const saved = localStorage.getItem(draftKey);
                if (saved) {
                    const parsed = JSON.parse(saved);
                    if (parsed.capaianPraktik || parsed.kendalaPraktik || parsed.linkBuktiKarya || parsed.photoDataUrl) {
                        setCapaianPraktik(parsed.capaianPraktik || '');
                        setKendalaPraktik(parsed.kendalaPraktik || '');
                        setLinkBuktiKarya(parsed.linkBuktiKarya || '');
                        if (parsed.photoDataUrl) {
                            setPhotoDataUrl(parsed.photoDataUrl);
                            setPhotoFileName(parsed.photoFileName || 'Foto Dokumentasi');
                            setBuktiType('photo');
                        }
                        if (parsed.statusCapaian) setStatusCapaian(parsed.statusCapaian);
                        setDraftRestored(true);
                    }
                }
            } catch {
                // Abaikan
            }
        }
    }, [todayLogbook, draftKey]);

    // Debounced auto-save ke localStorage (350ms)
    useEffect(() => {
        if (todayLogbook || typeof window === 'undefined') return;

        const timer = setTimeout(() => {
            try {
                if (capaianPraktik || kendalaPraktik || linkBuktiKarya || photoDataUrl || statusCapaian !== 'hijau') {
                    localStorage.setItem(draftKey, JSON.stringify({
                        capaianPraktik,
                        kendalaPraktik,
                        linkBuktiKarya,
                        photoDataUrl,
                        photoFileName,
                        statusCapaian,
                    }));
                }
            } catch {
                // Abaikan
            }
        }, 350);

        return () => clearTimeout(timer);
    }, [capaianPraktik, kendalaPraktik, linkBuktiKarya, photoDataUrl, photoFileName, statusCapaian, draftKey, todayLogbook]);

    const clearDraft = () => {
        if (typeof window !== 'undefined') {
            localStorage.removeItem(draftKey);
        }
        setCapaianPraktik('');
        setKendalaPraktik('');
        setLinkBuktiKarya('');
        setPhotoDataUrl(null);
        setPhotoFileName('');
        setBuktiType('url');
        setStatusCapaian('hijau');
        setDraftRestored(false);
        setShowResetConfirm(false);
    };

    const handleUrlBlur = () => {
        const trimmed = linkBuktiKarya.trim();
        if (!trimmed) return;
        if (!/^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(trimmed)) {
            setLinkBuktiKarya(`https://${trimmed}`);
        }
    };

    const handleAddTopic = (topic: string) => {
        const prefix = `[${topic}] `;
        if (!capaianPraktik.includes(prefix)) {
            setCapaianPraktik((prev) => (prev ? `${prefix}${prev}` : prefix));
        }
    };

    const toggleSpeechRecognition = () => {
        if (!speechSupported) return;

        const w = window as WindowWithSpeech;
        const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
        if (!SpeechRec) return;
        if (isListeningCapaian) {
            if (recognitionRef.current) {
                recognitionRef.current.stop();
            }
            setIsListeningCapaian(false);
            return;
        }

        try {
            const recognition = new SpeechRec();
            recognition.lang = 'id-ID';
            recognition.continuous = false;
            recognition.interimResults = false;

            recognition.onstart = () => {
                setIsListeningCapaian(true);
            };

            recognition.onresult = (event: SpeechRecognitionEventLike) => {
                const speechResult = event.results[0][0].transcript;
                if (speechResult) {
                    setCapaianPraktik((prev) => (prev ? `${prev} ${speechResult}` : speechResult));
                }
                setIsListeningCapaian(false);
            };

            recognition.onerror = () => {
                setIsListeningCapaian(false);
            };

            recognition.onend = () => {
                setIsListeningCapaian(false);
            };

            recognitionRef.current = recognition;
            recognition.start();
        } catch {
            setIsListeningCapaian(false);
        }
    };

    const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setIsCompressingPhoto(true);
        try {
            const compressed = await compressImageFile(file);
            setPhotoDataUrl(compressed);
            setPhotoFileName(file.name || 'dokumentasi_praktik.jpg');
            setBuktiType('photo');
            setLinkBuktiKarya(compressed);
        } catch {
            setStatusMessage({
                type: 'error',
                text: 'Gagal memproses foto. Pastikan format berkas didukung.',
            });
        } finally {
            setIsCompressingPhoto(false);
        }
    };

    const removePhoto = () => {
        setPhotoDataUrl(null);
        setPhotoFileName('');
        if (buktiType === 'photo') {
            setLinkBuktiKarya('');
        }
    };

    const toggleExpand = (id: string | number) => {
        setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
    };

    const handleCopyPortfolioSummary = () => {
        if (logbooks.length === 0) return;

        const studentName = user?.nama_lengkap || user?.name || 'Siswa DTP';
        const studentClass = user?.kelas || 'XI DTP';
        let text = `RINGKASAN PORTOFOLIO PRAKTIKUM DTP TELKOM\n`;
        text += `Nama Siswa: ${studentName} (${studentClass})\n`;
        text += `Jadwal: Setiap ${scheduleDay}\n`;
        text += `Bidang: ${user?.bidang?.nama_bidang || 'Teknik Jaringan Akses'}\n`;
        text += `Total Sesi Tuntas: ${stats.green} dari ${logbooks.length} pertemuan\n`;
        text += `--------------------------------------------------\n\n`;

        unifiedSessions.forEach((item, idx) => {
            text += `SESI ${String(idx + 1).padStart(2, '0')} - ${item.formattedDate}\n`;
            if (item.material) {
                text += `Modul: ${item.material.title} (${item.material.teacherName})\n`;
            }
            if (item.logbook) {
                const { capaian, kendala } = parseStructuredReflection(item.logbook.ringkasan_aktivitas || item.logbook.kegiatan);
                text += `Hasil Praktik: ${capaian}\n`;
                if (kendala) text += `Kendala: ${kendala}\n`;
                if (item.logbook.link_bukti_karya && !item.logbook.link_bukti_karya.startsWith('data:image/')) {
                    text += `Tautan Bukti: ${item.logbook.link_bukti_karya}\n`;
                }
            } else {
                text += `Logbook: Belum diisi\n`;
            }
            text += `\n`;
        });

        if (navigator.clipboard) {
            navigator.clipboard.writeText(text);
            setStatusMessage({
                type: 'success',
                text: 'Ringkasan portofolio berhasil disalin.',
            });
            setTimeout(() => setStatusMessage(null), 3000);
        }
    };

    const startEditing = () => {
        if (!todayLogbook) return;
        const rawStatus = (todayLogbook.status_capaian || '').toLowerCase();
        if (rawStatus.includes('merah')) setStatusCapaian('merah');
        else if (rawStatus.includes('kuning')) setStatusCapaian('kuning');
        else setStatusCapaian('hijau');

        const { capaian, kendala } = parseStructuredReflection(todayLogbook.ringkasan_aktivitas || todayLogbook.kegiatan);
        setCapaianPraktik(capaian);
        setKendalaPraktik(kendala);

        const currentLink = todayLogbook.link_bukti_karya || '';
        if (currentLink.startsWith('data:image/') || currentLink.includes('/storage/')) {
            setPhotoDataUrl(currentLink);
            setPhotoFileName('Dokumentasi Terlampir');
            setBuktiType('photo');
            setLinkBuktiKarya(currentLink);
        } else {
            setLinkBuktiKarya(currentLink);
            setBuktiType('url');
        }

        setIsEditing(true);
        setMobileTab('today');
    };

    const cancelEditing = () => {
        setIsEditing(false);
        setStatusMessage(null);
    };

    // Submit Logbook
    const handleSubmit = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();

        if (!isTodayActiveSession) {
            setStatusMessage({
                type: 'error',
                text: `Pengisian logbook hanya dapat dilakukan pada hari sesi Anda: setiap ${scheduleDay}.`,
            });
            return;
        }

        const trimmedCapaian = capaianPraktik.trim();
        if (!trimmedCapaian) {
            setStatusMessage({
                type: 'error',
                text: 'Hasil praktikum wajib diisi.',
            });
            return;
        }

        const fullSummary = kendalaPraktik.trim()
            ? `[Capaian] ${trimmedCapaian}\n\n[Kendala & Diskusi] ${kendalaPraktik.trim()}`
            : trimmedCapaian;

        let finalLink = buktiType === 'photo' && photoDataUrl ? photoDataUrl : linkBuktiKarya.trim();
        if (buktiType === 'url' && finalLink && !/^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(finalLink)) {
            finalLink = `https://${finalLink}`;
            setLinkBuktiKarya(finalLink);
        }

        setSubmitting(true);
        setStatusMessage(null);

        const payloadData = {
            tanggal_kegiatan: todayDateString,
            ringkasan_aktivitas: fullSummary,
            status_capaian: statusCapaian,
            link_bukti_karya: finalLink || undefined,
        };

        try {
            if (todayLogbook?.id_logbook || todayLogbook?.id) {
                const targetId = todayLogbook.id_logbook || todayLogbook.id;
                await logbookService.update(targetId, payloadData);
                setStatusMessage({
                    type: 'success',
                    text: 'Logbook hari ini berhasil diperbarui.',
                });
            } else {
                await logbookService.store(payloadData);
                setStatusMessage({
                    type: 'success',
                    text: 'Logbook hari ini berhasil disimpan.',
                });
            }

            if (typeof window !== 'undefined') {
                localStorage.removeItem(draftKey);
            }
            setIsEditing(false);
            setDraftRestored(false);
            fetchData();
        } catch {
            if (typeof window !== 'undefined') {
                localStorage.setItem(offlinePendingKey, JSON.stringify(payloadData));
                setStatusMessage({
                    type: 'info',
                    text: 'Jaringan terputus. Data disimpan di perangkat dan otomatis terkirim saat online.',
                });
                setIsEditing(false);
            } else {
                setStatusMessage({
                    type: 'error',
                    text: 'Gagal menyimpan logbook. Periksa koneksi internet Anda.',
                });
            }
        } finally {
            setSubmitting(false);
            setTimeout(() => setStatusMessage(null), 4000);
        }
    };

    // Statistik Capaian Logbook
    const stats = useMemo(() => {
        let green = 0;
        let yellow = 0;
        let red = 0;

        logbooks.forEach((lb) => {
            const rawStatus = (lb.status_capaian || '').toLowerCase();
            if (rawStatus.includes('merah') || rawStatus === 'red') red++;
            else if (rawStatus.includes('kuning') || rawStatus === 'yellow') yellow++;
            else green++;
        });

        return { green, yellow, red, total: logbooks.length };
    }, [logbooks]);

    // Linimasa Sesi Terpadu (Hanya untuk modul jalur siswa dan logbook siswa)
    const unifiedSessions = useMemo(() => {
        const dateSet = new Set<string>();

        trackMaterials.forEach(m => {
            const d = (m.date || m.tanggal_sesi || '').split('T')[0];
            if (d) dateSet.add(d);
        });

        logbooks.forEach(lb => {
            const d = (lb.tanggal_kegiatan || lb.tanggal || '').split('T')[0];
            if (d) dateSet.add(d);
        });

        const sortedDates = Array.from(dateSet).sort((a, b) => b.localeCompare(a));

        return sortedDates.map((dateStr) => {
            const matchedMat = trackMaterials.find(m => (m.date || m.tanggal_sesi || '').startsWith(dateStr)) || null;
            const matchedLb = logbooks.find(lb => (lb.tanggal_kegiatan || lb.tanggal || '').startsWith(dateStr)) || null;
            const dateObj = new Date(dateStr);
            const formattedDate = dateObj.toLocaleDateString('id-ID', {
                weekday: 'long',
                day: 'numeric',
                month: 'short',
                year: 'numeric'
            });

            return {
                id: dateStr,
                date: dateStr,
                formattedDate,
                material: matchedMat,
                logbook: matchedLb,
                isToday: dateStr === todayDateString,
            };
        });
    }, [trackMaterials, logbooks, todayDateString]);

    // Filter Linimasa Sesi
    const filteredSessions = useMemo(() => {
        return unifiedSessions.filter((item) => {
            const rawStatus = (item.logbook?.status_capaian || '').toLowerCase();
            const normalizedStatus = rawStatus.includes('merah')
                ? 'merah'
                : rawStatus.includes('kuning')
                ? 'kuning'
                : 'hijau';

            if (filterStatus !== 'all' && (!item.logbook || normalizedStatus !== filterStatus)) {
                return false;
            }

            if (searchQuery.trim()) {
                const q = searchQuery.toLowerCase();
                const matTitle = (item.material?.title || '').toLowerCase();
                const matDesc = (item.material?.description || '').toLowerCase();
                const act = (item.logbook?.ringkasan_aktivitas || item.logbook?.kegiatan || '').toLowerCase();
                const date = item.date.toLowerCase();
                return matTitle.includes(q) || matDesc.includes(q) || act.includes(q) || date.includes(q);
            }

            return true;
        });
    }, [unifiedSessions, filterStatus, searchQuery]);

    const liveArtifactMeta = useMemo(() => {
        if (buktiType === 'photo' && photoDataUrl) {
            return { label: 'Foto Siap Dilampirkan', isPhoto: true, color: 'bg-emerald-50 text-emerald-800 border-emerald-300' };
        }
        return getArtifactMeta(linkBuktiKarya);
    }, [linkBuktiKarya, photoDataUrl, buktiType]);

    return (
        <div className="w-full max-w-[1680px] mx-auto space-y-4 sm:space-y-5 pb-24 sm:pb-16">
            {/* ── 1. HEADER HALAMAN ── */}
            <div className="pt-1">
                {/* Mobile Topbar */}
                <div className="flex sm:hidden items-center justify-between min-h-[44px] gap-2 pb-1">
                    <Link
                        href="/"
                        className="w-9 h-9 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-700 flex items-center justify-center transition-colors active:scale-95 shrink-0"
                        title="Kembali ke Dashboard"
                    >
                        <ArrowLeft className="w-4.5 h-4.5" />
                    </Link>

                    <h1 className="text-base font-extrabold text-neutral-900 tracking-tight truncate flex-1 text-center">
                        Sesi &amp; Logbook
                    </h1>

                    <span className="text-[11px] font-mono text-neutral-500 bg-neutral-100 px-2 py-1 rounded-md shrink-0">
                        {todayDateString.slice(5)}
                    </span>
                </div>

                {/* Desktop Header */}
                <div className="hidden sm:flex flex-row items-center justify-between gap-4 py-1">
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-neutral-900 tracking-tight">
                        Sesi &amp; Logbook Praktikum
                    </h1>

                    <span className="text-xs sm:text-sm font-semibold text-neutral-700 font-sans">
                        {formattedToday}
                    </span>
                </div>

                {/* Mobile View Switcher */}
                <div className="flex sm:hidden p-1 bg-neutral-100 rounded-xl border border-neutral-200/80 mt-2">
                    <button
                        type="button"
                        onClick={() => setMobileTab('today')}
                        className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all text-center ${
                            mobileTab === 'today'
                                ? 'bg-white text-neutral-900 shadow-2xs'
                                : 'text-neutral-500 hover:text-neutral-900'
                        }`}
                    >
                        Sesi Hari Ini
                    </button>
                    <button
                        type="button"
                        onClick={() => setMobileTab('archive')}
                        className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all text-center ${
                            mobileTab === 'archive'
                                ? 'bg-white text-neutral-900 shadow-2xs'
                                : 'text-neutral-500 hover:text-neutral-900'
                        }`}
                    >
                        Riwayat ({unifiedSessions.length})
                    </button>
                </div>
            </div>

            {/* Alert Status Global */}
            {statusMessage && (
                <div
                    className={`p-3 rounded-xl text-xs flex items-center justify-between gap-3 animate-in fade-in duration-150 ${
                        statusMessage.type === 'success'
                            ? 'bg-emerald-50 text-emerald-950 border border-emerald-300'
                            : statusMessage.type === 'info'
                            ? 'bg-blue-50 text-blue-950 border border-blue-200'
                            : 'bg-red-50 text-red-950 border border-red-300'
                    }`}
                >
                    <div className="flex items-center gap-2 min-w-0">
                        {statusMessage.type === 'success' ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : statusMessage.type === 'info' ? (
                            <UploadCloud className="w-4 h-4 text-blue-600 shrink-0" />
                        ) : (
                            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                        )}
                        <span className="font-medium truncate">{statusMessage.text}</span>
                    </div>
                    <button
                        onClick={() => setStatusMessage(null)}
                        className="text-xs font-bold hover:underline opacity-80 cursor-pointer shrink-0"
                    >
                        Tutup
                    </button>
                </div>
            )}

            {/* ── 2. SEKSI UTAMA: SESI HARI INI ATAU STATUS BUKAN JADWAL SESI ── */}
            <div className={`${mobileTab === 'archive' ? 'hidden sm:block' : 'block'}`}>
                {isTodayActiveSession ? (
                    /* ═══════════════════════════════════════════════════════════════════ */
                    /* HARI INI ADALAH JADWAL PRAKTIKUM AKTIF SISWA                       */
                    /* ═══════════════════════════════════════════════════════════════════ */
                    <div className="bg-white rounded-2xl border border-neutral-200/90 shadow-xs overflow-hidden">
                        {/* Header Baris Sesi Hari Ini */}
                        <div className="bg-neutral-50/80 px-4 sm:px-6 py-3 border-b border-neutral-200/80 flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-2">
                                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                                <h2 className="text-xs sm:text-sm font-bold text-neutral-900 tracking-tight">
                                    Sesi Praktikum Hari Ini
                                </h2>
                            </div>

                            {todayLogbook && !isEditing && (
                                <button
                                    type="button"
                                    onClick={startEditing}
                                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold bg-white border border-neutral-200 hover:bg-neutral-50 text-neutral-800 transition-colors shadow-2xs cursor-pointer"
                                >
                                    <Edit3 className="w-3.5 h-3.5 text-neutral-600" />
                                    <span>Perbarui Logbook</span>
                                </button>
                            )}
                        </div>

                        {/* Split 2 Kolom: Modul di Kiri (45%) & Logbook di Kanan (55%) */}
                        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-neutral-200/80">
                            {/* KOLOM KIRI: MODUL PEMBELAJARAN */}
                            <div className="lg:col-span-5 p-4 sm:p-6 space-y-4 bg-neutral-50/30">
                                <div className="space-y-1">
                                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-400">
                                        Modul Pembelajaran
                                    </span>
                                    <h3 className="text-base sm:text-lg font-extrabold text-neutral-900 leading-snug">
                                        {todayMaterial?.title || 'Modul Praktikum Hari Ini'}
                                    </h3>
                                    {todayMaterial?.description && (
                                        <p className="text-xs text-neutral-600 leading-relaxed pt-0.5">
                                            {todayMaterial.description}
                                        </p>
                                    )}
                                </div>

                                {/* Metadata Pengajar */}
                                <div className="p-3.5 rounded-xl bg-white border border-neutral-200/80 space-y-2 shadow-2xs text-xs">
                                    <div className="flex items-center justify-between">
                                        <span className="text-neutral-500">Pengajar:</span>
                                        <span className="font-semibold text-neutral-900">
                                            {todayMaterial?.teacherName || user?.bidang?.nama_guru || 'Instruktur DTP'}
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-between border-t border-neutral-100 pt-2">
                                        <span className="text-neutral-500">Bidang:</span>
                                        <span className="font-semibold text-neutral-800">
                                            {todayMaterial?.subject || user?.bidang?.nama_bidang || 'Teknik Jaringan Akses'}
                                        </span>
                                    </div>
                                </div>

                                {/* Aksi Modul */}
                                {todayMaterial?.contentUrl ? (
                                    <div className="space-y-2 pt-1">
                                        <a
                                            href={getStorageUrl(todayMaterial.contentUrl)}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="w-full h-10 px-4 rounded-xl bg-neutral-900 hover:bg-neutral-800 active:scale-[0.99] text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-2xs transition-all cursor-pointer"
                                        >
                                            <Download className="w-4 h-4 text-neutral-300" />
                                            <span>Unduh Modul (PDF)</span>
                                            <ArrowUpRight className="w-3.5 h-3.5 text-neutral-400" />
                                        </a>

                                        <button
                                            type="button"
                                            onClick={() => setPreviewMaterialModal(todayMaterial)}
                                            className="w-full h-9 rounded-xl bg-white border border-neutral-200 hover:bg-neutral-50 text-neutral-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors shadow-2xs cursor-pointer"
                                        >
                                            <Eye className="w-3.5 h-3.5 text-neutral-500" />
                                            <span>Pratinjau Modul</span>
                                        </button>
                                    </div>
                                ) : (
                                    <div className="p-3.5 rounded-xl border border-dashed border-neutral-300 text-center space-y-1 bg-white">
                                        <FileText className="w-5 h-5 text-neutral-400 mx-auto" />
                                        <p className="text-xs font-semibold text-neutral-700">Modul Belum Diunggah</p>
                                        <p className="text-[11px] text-neutral-400">
                                            Instruksi praktikum disampaikan langsung oleh pengajar di lab.
                                        </p>
                                    </div>
                                )}
                            </div>

                            {/* KOLOM KANAN: FORM ATAU HASIL LOGBOOK */}
                            <div className="lg:col-span-7 p-4 sm:p-6 space-y-4 bg-white">
                                {todayLogbook && !isEditing ? (
                                    /* HASIL JURNAL HARI INI JIKA SUDAH DISIMPAN */
                                    <div className="space-y-4">
                                        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-neutral-100 flex-wrap">
                                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold bg-emerald-50 text-emerald-950 border border-emerald-300">
                                                <Check className="w-3.5 h-3.5 text-emerald-700" />
                                                Logbook Terkirim
                                            </span>

                                            <div className="flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg border border-neutral-200 bg-white shadow-2xs">
                                                <span
                                                    className={`w-2 h-2 rounded-full ${
                                                        (todayLogbook.status_capaian || '').toLowerCase().includes('merah')
                                                            ? 'bg-[#D6001C]'
                                                            : (todayLogbook.status_capaian || '').toLowerCase().includes('kuning')
                                                            ? 'bg-amber-600'
                                                            : 'bg-emerald-600'
                                                    }`}
                                                />
                                                <span className="text-neutral-800">
                                                    {(todayLogbook.status_capaian || '').toLowerCase().includes('merah')
                                                        ? 'Butuh Arahan'
                                                        : (todayLogbook.status_capaian || '').toLowerCase().includes('kuning')
                                                        ? 'Dalam Proses'
                                                        : 'Tuntas Mandiri'}
                                                </span>
                                            </div>
                                        </div>

                                        <div className="space-y-3">
                                            {(() => {
                                                const { capaian, kendala } = parseStructuredReflection(
                                                    todayLogbook.ringkasan_aktivitas || todayLogbook.kegiatan
                                                );
                                                return (
                                                    <>
                                                        <div className="p-3.5 rounded-xl bg-neutral-50/70 border border-neutral-200/70 space-y-1">
                                                            <span className="text-[11px] font-bold text-neutral-700">Hasil Praktikum:</span>
                                                            <p className="text-xs sm:text-sm text-neutral-800 whitespace-pre-line leading-relaxed">
                                                                {capaian || '-'}
                                                            </p>
                                                        </div>

                                                        {kendala && (
                                                            <div className="p-3.5 rounded-xl bg-neutral-50/70 border border-neutral-200/70 space-y-1">
                                                                <span className="text-[11px] font-bold text-neutral-700">Kendala &amp; Solusi:</span>
                                                                <p className="text-xs sm:text-sm text-neutral-800 whitespace-pre-line leading-relaxed">
                                                                    {kendala}
                                                                </p>
                                                            </div>
                                                        )}
                                                    </>
                                                );
                                            })()}

                                            {todayLogbook.link_bukti_karya && (
                                                <div className="pt-1">
                                                    {todayLogbook.link_bukti_karya.startsWith('data:image/') ||
                                                    todayLogbook.link_bukti_karya.includes('/storage/') ? (
                                                        <div className="flex items-center gap-3 p-2.5 rounded-xl bg-neutral-50 border border-neutral-200">
                                                            <Image
                                                                src={getStorageUrl(todayLogbook.link_bukti_karya)}
                                                                alt="Dokumentasi Praktikum"
                                                                width={56}
                                                                height={56}
                                                                unoptimized
                                                                onClick={() => setPreviewPhotoModal(getStorageUrl(todayLogbook.link_bukti_karya!))}
                                                                className="w-14 h-14 rounded-lg object-cover border border-neutral-200 cursor-pointer shadow-2xs hover:opacity-90"
                                                            />
                                                            <div className="min-w-0">
                                                                <p className="text-xs font-bold text-neutral-900 truncate">Foto Dokumentasi Lab</p>
                                                                <span className="text-[11px] text-neutral-500">Klik untuk melihat foto penuh</span>
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <a
                                                            href={todayLogbook.link_bukti_karya}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="inline-flex items-center gap-2 text-xs font-semibold px-3 py-2 rounded-xl bg-neutral-50 hover:bg-neutral-100 border border-neutral-200 text-neutral-800 transition-colors shadow-2xs"
                                                        >
                                                            <Link2 className="w-4 h-4 text-neutral-500" />
                                                            <span className="truncate max-w-xs">{todayLogbook.link_bukti_karya}</span>
                                                            <ArrowUpRight className="w-3.5 h-3.5 text-neutral-400" />
                                                        </a>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                ) : (
                                    /* FORM PENGISIAN LOGBOOK */
                                    <form onSubmit={handleSubmit} className="space-y-4">
                                        <div className="flex items-center justify-between pb-1 border-b border-neutral-100">
                                            <h3 className="text-xs sm:text-sm font-bold text-neutral-900">
                                                {isEditing ? 'Perbarui Logbook' : 'Catatan Logbook Hari Ini'}
                                            </h3>

                                            {(!todayLogbook && !isEditing) && (
                                                <button
                                                    type="button"
                                                    onClick={() => setShowResetConfirm(true)}
                                                    className="text-[11px] text-neutral-400 hover:text-neutral-700 inline-flex items-center gap-1 cursor-pointer"
                                                >
                                                    <RotateCcw className="w-3 h-3" />
                                                    <span>Bersihkan</span>
                                                </button>
                                            )}
                                        </div>

                                        {/* Status Capaian Praktikum */}
                                        <div className="space-y-1.5">
                                            <label className="text-xs font-bold text-neutral-800 block">
                                                Status Pengerjaan
                                            </label>
                                            <div className="grid grid-cols-3 gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => setStatusCapaian('hijau')}
                                                    className={`py-2 px-2.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                                                        statusCapaian === 'hijau'
                                                            ? 'bg-emerald-50 text-emerald-950 border-emerald-400 shadow-2xs'
                                                            : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50'
                                                    }`}
                                                >
                                                    <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                                                    <span className="truncate">Tuntas Mandiri</span>
                                                </button>

                                                <button
                                                    type="button"
                                                    onClick={() => setStatusCapaian('kuning')}
                                                    className={`py-2 px-2.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                                                        statusCapaian === 'kuning'
                                                            ? 'bg-amber-50 text-amber-950 border-amber-400 shadow-2xs'
                                                            : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50'
                                                    }`}
                                                >
                                                    <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                                                    <span className="truncate">Dalam Proses</span>
                                                </button>

                                                <button
                                                    type="button"
                                                    onClick={() => setStatusCapaian('merah')}
                                                    className={`py-2 px-2.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                                                        statusCapaian === 'merah'
                                                            ? 'bg-red-50 text-red-950 border-red-400 shadow-2xs'
                                                            : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50'
                                                    }`}
                                                >
                                                    <span className="w-2 h-2 rounded-full bg-[#D6001C] shrink-0" />
                                                    <span className="truncate">Butuh Arahan</span>
                                                </button>
                                            </div>
                                        </div>

                                        {/* Hasil Praktikum */}
                                        <div className="space-y-1.5">
                                            <div className="flex items-center justify-between">
                                                <label htmlFor="capaian" className="text-xs font-bold text-neutral-900 block">
                                                    Hasil Praktikum <span className="text-[#D6001C]">*</span>
                                                </label>

                                                <div className="flex items-center gap-2">
                                                    {speechSupported && (
                                                        <button
                                                            type="button"
                                                            onClick={toggleSpeechRecognition}
                                                            className={`p-1 rounded-md text-[11px] inline-flex items-center gap-1 cursor-pointer transition-colors ${
                                                                isListeningCapaian
                                                                    ? 'bg-red-100 text-[#D6001C] animate-pulse font-bold'
                                                                    : 'bg-neutral-100 hover:bg-neutral-200 text-neutral-600'
                                                            }`}
                                                            title={isListeningCapaian ? 'Mendengarkan...' : 'Dikte suara'}
                                                        >
                                                            {isListeningCapaian ? <MicOff className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
                                                            <span className="hidden sm:inline">
                                                                {isListeningCapaian ? 'Merekam...' : 'Dikte'}
                                                            </span>
                                                        </button>
                                                    )}
                                                    <span className="text-[10px] font-mono text-neutral-400">
                                                        {capaianPraktik.length} karakter
                                                    </span>
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-1 flex-wrap pt-0.5">
                                                <span className="text-[10px] text-neutral-400 font-medium">Topik:</span>
                                                {TOPIC_CHIPS.map((chip) => (
                                                    <button
                                                        key={chip}
                                                        type="button"
                                                        onClick={() => handleAddTopic(chip)}
                                                        className="text-[10px] px-2 py-0.5 rounded-md bg-neutral-100 hover:bg-neutral-200 text-neutral-700 transition-colors cursor-pointer"
                                                    >
                                                        +{chip}
                                                    </button>
                                                ))}
                                            </div>

                                            <textarea
                                                id="capaian"
                                                rows={3}
                                                value={capaianPraktik}
                                                onChange={(e) => setCapaianPraktik(e.target.value)}
                                                placeholder="Tuliskan konfigurasi lab, pengujian, atau modul yang berhasil diselesaikan hari ini..."
                                                className="w-full rounded-xl border border-neutral-200 p-3 text-xs sm:text-sm text-neutral-900 placeholder:text-neutral-400 shadow-2xs focus:border-[#D6001C] focus:outline-hidden"
                                            />
                                        </div>

                                        {/* Kendala & Solusi */}
                                        <div className="space-y-1.5">
                                            <label htmlFor="kendala" className="text-xs font-bold text-neutral-800 block">
                                                Kendala &amp; Solusi (Opsional)
                                            </label>
                                            <textarea
                                                id="kendala"
                                                rows={2}
                                                value={kendalaPraktik}
                                                onChange={(e) => setKendalaPraktik(e.target.value)}
                                                placeholder="Catat kendala perangkat, error konfigurasi, atau solusi yang diarahkan guru..."
                                                className="w-full rounded-xl border border-neutral-200 p-3 text-xs sm:text-sm text-neutral-900 placeholder:text-neutral-400 shadow-2xs focus:border-[#D6001C] focus:outline-hidden"
                                            />
                                        </div>

                                        {/* Dokumentasi Karya */}
                                        <div className="space-y-2">
                                            <div className="flex items-center justify-between">
                                                <label className="text-xs font-bold text-neutral-800 block">
                                                    Dokumentasi (Foto / Tautan)
                                                </label>
                                                <div className="inline-flex rounded-lg border border-neutral-200 bg-neutral-50 p-0.5 text-[11px]">
                                                    <button
                                                        type="button"
                                                        onClick={() => setBuktiType('photo')}
                                                        className={`px-2 py-0.5 rounded transition-all cursor-pointer ${
                                                            buktiType === 'photo' ? 'bg-white text-neutral-900 shadow-2xs font-bold' : 'text-neutral-500 hover:text-neutral-800'
                                                        }`}
                                                    >
                                                        Foto Kamera Lab
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setBuktiType('url')}
                                                        className={`px-2 py-0.5 rounded transition-all cursor-pointer ${
                                                            buktiType === 'url' ? 'bg-white text-neutral-900 shadow-2xs font-bold' : 'text-neutral-500 hover:text-neutral-800'
                                                        }`}
                                                    >
                                                        Tautan URL
                                                    </button>
                                                </div>
                                            </div>

                                            {buktiType === 'photo' ? (
                                                <div className="space-y-2">
                                                    <input
                                                        type="file"
                                                        ref={cameraInputRef}
                                                        accept="image/*"
                                                        capture="environment"
                                                        onChange={handlePhotoUpload}
                                                        className="hidden"
                                                    />
                                                    <input
                                                        type="file"
                                                        ref={galleryInputRef}
                                                        accept="image/*"
                                                        onChange={handlePhotoUpload}
                                                        className="hidden"
                                                    />

                                                    {photoDataUrl ? (
                                                        <div className="relative rounded-xl border border-neutral-200 p-2.5 bg-neutral-50 flex items-center justify-between gap-3 shadow-2xs">
                                                            <div className="flex items-center gap-2.5 min-w-0">
                                                                <Image
                                                                    src={photoDataUrl}
                                                                    alt="Preview"
                                                                    width={48}
                                                                    height={48}
                                                                    unoptimized
                                                                    onClick={() => setPreviewPhotoModal(photoDataUrl)}
                                                                    className="w-12 h-12 rounded-lg object-cover border border-neutral-200 cursor-pointer shrink-0"
                                                                />
                                                                <div className="min-w-0">
                                                                    <p className="text-xs font-bold text-neutral-900 truncate">
                                                                        {photoFileName}
                                                                    </p>
                                                                    <span className="text-[10px] text-emerald-700 font-medium inline-flex items-center gap-1">
                                                                        <Check className="w-3 h-3" />
                                                                        Foto siap dilampirkan
                                                                    </span>
                                                                </div>
                                                            </div>
                                                            <button
                                                                type="button"
                                                                onClick={removePhoto}
                                                                className="p-1.5 rounded-lg text-neutral-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                                                                title="Hapus foto"
                                                            >
                                                                <Trash2 className="w-4 h-4" />
                                                            </button>
                                                        </div>
                                                    ) : (
                                                        <div className="grid grid-cols-2 gap-2">
                                                            <button
                                                                type="button"
                                                                onClick={() => cameraInputRef.current?.click()}
                                                                disabled={isCompressingPhoto}
                                                                className="p-3 rounded-xl border border-neutral-200 hover:border-neutral-300 hover:bg-neutral-50 flex flex-col items-center justify-center gap-1 text-center cursor-pointer transition-all bg-white shadow-2xs"
                                                            >
                                                                <Camera className="w-5 h-5 text-[#D6001C]" />
                                                                <span className="text-xs font-bold text-neutral-800">Jepret Kamera</span>
                                                                <span className="text-[10px] text-neutral-400">Kamera perangkat</span>
                                                            </button>

                                                            <button
                                                                type="button"
                                                                onClick={() => galleryInputRef.current?.click()}
                                                                disabled={isCompressingPhoto}
                                                                className="p-3 rounded-xl border border-neutral-200 hover:border-neutral-300 hover:bg-neutral-50 flex flex-col items-center justify-center gap-1 text-center cursor-pointer transition-all bg-white shadow-2xs"
                                                            >
                                                                <ImageIcon className="w-5 h-5 text-neutral-700" />
                                                                <span className="text-xs font-bold text-neutral-800">Pilih dari Galeri</span>
                                                                <span className="text-[10px] text-neutral-400">Album perangkat</span>
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                            ) : (
                                                <div className="space-y-1">
                                                    <div className="relative">
                                                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-neutral-400">
                                                            <Link2 className="w-4 h-4" />
                                                        </div>
                                                        <input
                                                            type="text"
                                                            inputMode="url"
                                                            value={linkBuktiKarya}
                                                            onChange={(e) => setLinkBuktiKarya(e.target.value)}
                                                            onBlur={handleUrlBlur}
                                                            placeholder="github.com/..., figma.com/..., atau drive.google.com/..."
                                                            className="w-full pl-9 pr-3 py-2 rounded-xl border border-neutral-200 text-xs sm:text-sm text-neutral-900 placeholder:text-neutral-400 font-mono shadow-2xs focus:border-[#D6001C] focus:outline-hidden"
                                                        />
                                                    </div>
                                                    {liveArtifactMeta && (
                                                        <div className="flex items-center justify-between text-[11px] pt-0.5">
                                                            <span className={`px-2 py-0.5 rounded border font-semibold ${liveArtifactMeta.color}`}>
                                                                {liveArtifactMeta.label}
                                                            </span>
                                                            <span className="text-neutral-400 font-mono">Tautan dikenali</span>
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>

                                        {draftRestored && (
                                            <div className="flex items-center justify-between text-[11px] pt-1 border-t border-neutral-100">
                                                <span className="inline-flex items-center gap-1 text-emerald-700 font-mono">
                                                    <Check className="w-3 h-3 text-emerald-600" />
                                                    Draf sesi dipulihkan otomatis
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => setShowResetConfirm(true)}
                                                    className="text-neutral-500 hover:text-red-600 underline cursor-pointer"
                                                >
                                                    Bersihkan Draf
                                                </button>
                                            </div>
                                        )}

                                        <div className="space-y-2 pt-2">
                                            <button
                                                type="submit"
                                                disabled={submitting}
                                                className="w-full h-10 px-5 rounded-xl bg-[#D6001C] hover:bg-[#B50018] active:scale-[0.99] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer disabled:opacity-50"
                                            >
                                                {submitting ? (
                                                    <>
                                                        <Loader2 className="w-4 h-4 animate-spin" />
                                                        <span>Menyimpan Jurnal...</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <Check className="w-4 h-4" />
                                                        <span>{isEditing ? 'Simpan Pembaruan' : 'Kirim Logbook'}</span>
                                                    </>
                                                )}
                                            </button>

                                            {isEditing && (
                                                <button
                                                    type="button"
                                                    onClick={cancelEditing}
                                                    className="w-full h-9 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-700 text-xs font-semibold inline-flex items-center justify-center transition-colors cursor-pointer"
                                                >
                                                    Batal
                                                </button>
                                            )}
                                        </div>
                                    </form>
                                )}
                            </div>
                        </div>
                    </div>
                ) : (
                    /* ═══════════════════════════════════════════════════════════════════ */
                    /* BUKAN HARI JADWAL PRAKTIKUM SISWA                                  */
                    /* ═══════════════════════════════════════════════════════════════════ */
                    <div className="bg-white rounded-2xl border border-neutral-200/90 p-5 sm:p-6 shadow-xs space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-neutral-100">
                            <div className="flex items-center gap-3.5">
                                <div className="w-10 h-10 rounded-xl bg-neutral-100 border border-neutral-200 text-neutral-600 flex items-center justify-center shrink-0">
                                    <CalendarClock className="w-5 h-5 text-neutral-600" />
                                </div>
                                <div className="space-y-0.5">
                                    <h2 className="text-sm sm:text-base font-bold text-neutral-900 tracking-tight">
                                        Tidak Ada Sesi Praktikum Hari Ini
                                    </h2>
                                    <p className="text-xs text-neutral-500">
                                        Sesi berikutnya: <span className="font-semibold text-neutral-800">{nextSessionInfo.label} ({nextSessionInfo.formatted})</span> • 08:00 - 15:00 WIB
                                    </p>
                                </div>
                            </div>

                            <span className="text-xs font-mono font-semibold px-3 py-1.5 rounded-lg bg-neutral-50 border border-neutral-200 text-neutral-700 self-start sm:self-auto">
                                Jadwal: Setiap {scheduleDay}
                            </span>
                        </div>

                        {upcomingMaterialForTrack && (
                            <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="min-w-0 space-y-0.5">
                                    <span className="text-[10px] font-mono font-bold uppercase text-neutral-400">
                                        Modul Sesi Mendatang
                                    </span>
                                    <p className="text-xs sm:text-sm font-bold text-neutral-900 truncate">
                                        {upcomingMaterialForTrack.title}
                                    </p>
                                    <p className="text-[11px] text-neutral-500">
                                        Pengajar: {upcomingMaterialForTrack.teacherName}
                                    </p>
                                </div>

                                {upcomingMaterialForTrack.contentUrl && (
                                    <a
                                        href={getStorageUrl(upcomingMaterialForTrack.contentUrl)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1.5 h-8.5 px-3.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-semibold shadow-2xs transition-colors shrink-0"
                                    >
                                        <Download className="w-3.5 h-3.5" />
                                        <span>Unduh Modul</span>
                                    </a>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* ── 3. SEKSI ARSIP: RIWAYAT PRAKTIKUM & MODUL ── */}
            <div className={`space-y-4 ${mobileTab === 'today' ? 'hidden sm:block' : 'block'}`}>
                <div className="bg-white rounded-2xl border border-neutral-200/90 p-4 sm:p-5 shadow-xs space-y-4">
                    {/* Header Riwayat */}
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-neutral-100">
                        <div className="flex items-center gap-2">
                            <h2 className="text-sm sm:text-base font-bold text-neutral-900 tracking-tight">
                                Riwayat Praktikum &amp; Modul
                            </h2>
                            <span className="text-[11px] font-mono font-bold text-neutral-700 bg-neutral-100 px-2 py-0.5 rounded">
                                {unifiedSessions.length} Sesi
                            </span>
                        </div>

                        <div className="flex items-center gap-2">
                            {logbooks.length > 0 && (
                                <button
                                    type="button"
                                    onClick={handleCopyPortfolioSummary}
                                    className="h-8 px-2.5 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer shrink-0"
                                    title="Salin rekap portofolio praktikum"
                                >
                                    <Copy className="w-3.5 h-3.5 text-neutral-500" />
                                    <span className="hidden sm:inline">Salin Portofolio</span>
                                </button>
                            )}

                            <div className="relative w-full sm:w-48">
                                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder="Cari sesi / modul..."
                                    className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-neutral-200 bg-white text-neutral-900 shadow-2xs focus:border-[#D6001C] focus:outline-hidden"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Filter Segmented Status */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                            type="button"
                            onClick={() => setFilterStatus('all')}
                            className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                                filterStatus === 'all'
                                    ? 'bg-neutral-900 text-white shadow-2xs'
                                    : 'bg-neutral-100 text-neutral-600 hover:text-neutral-900'
                            }`}
                        >
                            Semua ({unifiedSessions.length})
                        </button>

                        <button
                            type="button"
                            onClick={() => setFilterStatus('hijau')}
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                                filterStatus === 'hijau'
                                    ? 'bg-emerald-50 text-emerald-950 border border-emerald-300 font-bold'
                                    : 'bg-neutral-100 text-neutral-600 hover:text-neutral-900'
                            }`}
                        >
                            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                            <span>Tuntas</span>
                            <span className="text-[11px] font-mono text-neutral-500">({stats.green})</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setFilterStatus('kuning')}
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                                filterStatus === 'kuning'
                                    ? 'bg-amber-50 text-amber-950 border border-amber-300 font-bold'
                                    : 'bg-neutral-100 text-neutral-600 hover:text-neutral-900'
                            }`}
                        >
                            <span className="w-2 h-2 rounded-full bg-amber-600 shrink-0" />
                            <span>Proses</span>
                            <span className="text-[11px] font-mono text-neutral-500">({stats.yellow})</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setFilterStatus('merah')}
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                                filterStatus === 'merah'
                                    ? 'bg-red-50 text-red-950 border border-red-300 font-bold'
                                    : 'bg-neutral-100 text-neutral-600 hover:text-neutral-900'
                            }`}
                        >
                            <span className="w-2 h-2 rounded-full bg-[#D6001C] shrink-0" />
                            <span>Butuh Arahan</span>
                            <span className="text-[11px] font-mono text-neutral-500">({stats.red})</span>
                        </button>
                    </div>

                    {/* Linimasa Sesi Terpadu */}
                    {loading ? (
                        <div className="py-12 flex flex-col items-center justify-center text-neutral-400 gap-2">
                            <Loader2 className="w-6 h-6 animate-spin text-[#D6001C]" />
                            <span className="text-xs">Memuat linimasa praktikum...</span>
                        </div>
                    ) : filteredSessions.length > 0 ? (
                        <div className="relative pl-6 sm:pl-7 space-y-4 pt-1">
                            <div className="absolute left-2.5 sm:left-3 top-3 bottom-4 w-0.5 bg-neutral-200" />

                            {filteredSessions.map((item) => {
                                const rawStatus = (item.logbook?.status_capaian || '').toLowerCase();
                                const isGreen = rawStatus.includes('hijau') || rawStatus === 'green';
                                const isRed = rawStatus.includes('merah') || rawStatus === 'red';
                                const entryId = item.logbook?.id_logbook || item.logbook?.id || item.date;
                                const isExpanded = Boolean(expandedIds[entryId]);
                                const { capaian, kendala } = parseStructuredReflection(
                                    item.logbook?.ringkasan_aktivitas || item.logbook?.kegiatan || ''
                                );
                                const artifactMeta = getArtifactMeta(item.logbook?.link_bukti_karya);

                                return (
                                    <div key={item.date} className="relative group">
                                        <div
                                            className={`absolute -left-[20px] sm:-left-[22px] top-2 w-3.5 h-3.5 rounded-full border-2 border-white ring-2 transition-transform group-hover:scale-110 ${
                                                item.logbook
                                                    ? isGreen
                                                        ? 'bg-emerald-500 ring-emerald-200'
                                                        : isRed
                                                        ? 'bg-[#D6001C] ring-red-200'
                                                        : 'bg-amber-500 ring-amber-200'
                                                    : 'bg-neutral-300 ring-neutral-200'
                                            }`}
                                        />

                                        <div className="p-3.5 sm:p-4 rounded-xl border border-neutral-200/90 bg-white hover:border-neutral-300 transition-all shadow-2xs space-y-2.5">
                                            {/* Baris Tanggal & Badge Status */}
                                            <div className="flex items-center justify-between gap-2 flex-wrap">
                                                <div className="flex items-center gap-2">
                                                    <span className="text-xs font-bold text-neutral-900">
                                                        {item.formattedDate}
                                                    </span>
                                                    {item.isToday && (
                                                        <span className="text-[10px] font-bold font-mono px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                            HARI INI
                                                        </span>
                                                    )}
                                                </div>

                                                <div className="flex items-center gap-1.5">
                                                    {item.logbook ? (
                                                        <span
                                                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-md inline-flex items-center gap-1 ${
                                                                isGreen
                                                                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                                                    : isRed
                                                                    ? 'bg-red-50 text-red-800 border border-red-200'
                                                                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                                                            }`}
                                                        >
                                                            <span
                                                                className={`w-1.5 h-1.5 rounded-full ${
                                                                    isGreen
                                                                        ? 'bg-emerald-500'
                                                                        : isRed
                                                                        ? 'bg-[#D6001C]'
                                                                        : 'bg-amber-500'
                                                                }`}
                                                            />
                                                            {isGreen ? 'Tuntas' : isRed ? 'Butuh Arahan' : 'Proses'}
                                                        </span>
                                                    ) : (
                                                        <span className="text-[11px] font-medium text-neutral-400 bg-neutral-100 px-2 py-0.5 rounded">
                                                            Belum Mengisi Logbook
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            {/* Materi yang Diajarkan pada Sesi Ini */}
                                            {item.material && (
                                                <div className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-neutral-50 border border-neutral-200/70 text-xs">
                                                    <div className="min-w-0 flex items-center gap-2">
                                                        <FileText className="w-4 h-4 text-neutral-500 shrink-0" />
                                                        <div className="truncate">
                                                            <span className="font-semibold text-neutral-800 mr-2 truncate">
                                                                {item.material.title}
                                                            </span>
                                                            <span className="text-[11px] text-neutral-400 hidden sm:inline">
                                                                ({item.material.teacherName})
                                                            </span>
                                                        </div>
                                                    </div>

                                                    <div className="flex items-center gap-2 shrink-0">
                                                        <button
                                                            type="button"
                                                            onClick={() => setPreviewMaterialModal(item.material)}
                                                            className="text-[11px] text-neutral-600 hover:text-neutral-900 font-semibold inline-flex items-center gap-1 cursor-pointer"
                                                        >
                                                            <Eye className="w-3 h-3 text-neutral-400" />
                                                            <span className="hidden sm:inline">Pratinjau</span>
                                                        </button>

                                                        {item.material.contentUrl && (
                                                            <a
                                                                href={getStorageUrl(item.material.contentUrl)}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="text-[11px] text-neutral-700 hover:text-neutral-900 font-semibold inline-flex items-center gap-1"
                                                            >
                                                                <Download className="w-3 h-3 text-neutral-400" />
                                                                <span>Unduh</span>
                                                            </a>
                                                        )}
                                                    </div>
                                                </div>
                                            )}

                                            {/* Cuplikan Refleksi Logbook */}
                                            {item.logbook && (
                                                <div className="space-y-1.5 pt-0.5">
                                                    <p
                                                        className={`text-xs text-neutral-700 leading-relaxed ${
                                                            isExpanded ? '' : 'line-clamp-2'
                                                        }`}
                                                    >
                                                        {capaian}
                                                    </p>

                                                    {isExpanded && kendala && (
                                                        <div className="p-2.5 rounded-lg bg-amber-50/60 border border-amber-200/70 text-xs text-amber-950 space-y-0.5 mt-2">
                                                            <span className="text-[10px] font-bold text-amber-800 uppercase tracking-wider block">
                                                                Kendala &amp; Solusi:
                                                            </span>
                                                            <p className="whitespace-pre-line leading-relaxed">{kendala}</p>
                                                        </div>
                                                    )}

                                                    <div className="flex items-center justify-between pt-1 gap-2 flex-wrap">
                                                        {/* Link Bukti Karya */}
                                                        {artifactMeta ? (
                                                            item.logbook.link_bukti_karya &&
                                                            (item.logbook.link_bukti_karya.startsWith('data:image/') ||
                                                            item.logbook.link_bukti_karya.includes('/storage/')) ? (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setPreviewPhotoModal(getStorageUrl(item.logbook!.link_bukti_karya!))}
                                                                    className="inline-flex items-center gap-1.5 text-[11px] text-neutral-600 hover:text-neutral-900 cursor-pointer font-medium"
                                                                >
                                                                    <ImageIcon className="w-3.5 h-3.5 text-emerald-600" />
                                                                    <span>Lihat Foto Dokumentasi</span>
                                                                </button>
                                                            ) : (
                                                                <a
                                                                    href={item.logbook.link_bukti_karya || '#'}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    className="inline-flex items-center gap-1.5 text-[11px] text-neutral-600 hover:text-neutral-900 font-medium truncate max-w-xs"
                                                                >
                                                                    <Link2 className="w-3.5 h-3.5 text-neutral-400" />
                                                                    <span className="truncate">{item.logbook.link_bukti_karya}</span>
                                                                    <ArrowUpRight className="w-3 h-3 text-neutral-400" />
                                                                </a>
                                                            )
                                                        ) : (
                                                            <span />
                                                        )}

                                                        {(capaian.length > 120 || kendala) && (
                                                            <button
                                                                type="button"
                                                                onClick={() => toggleExpand(entryId)}
                                                                className="text-[11px] font-semibold text-neutral-500 hover:text-neutral-900 inline-flex items-center gap-1 cursor-pointer ml-auto"
                                                            >
                                                                <span>{isExpanded ? 'Ringkas' : 'Selengkapnya'}</span>
                                                                {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                        <div className="py-10 text-center space-y-1">
                            <FileText className="w-6 h-6 text-neutral-300 mx-auto" />
                            <p className="text-xs font-semibold text-neutral-700">Belum Ada Riwayat Sesi</p>
                            <p className="text-[11px] text-neutral-400">
                                Sesi praktikum dan logbook yang Anda kerjakan akan terangkum di sini.
                            </p>
                        </div>
                    )}
                </div>
            </div>

            {/* ── 4. STICKY BOTTOM ACTION DOCK (MOBILE FORM AKTIF) ── */}
            {isTodayActiveSession && mobileTab === 'today' && (!todayLogbook || isEditing) && (
                <div className="fixed bottom-0 left-0 right-0 p-3 bg-white/95 backdrop-blur-md border-t border-neutral-200 z-40 sm:hidden shadow-lg">
                    <button
                        type="button"
                        onClick={() => handleSubmit()}
                        disabled={submitting || !capaianPraktik.trim()}
                        className="w-full h-10 rounded-xl bg-[#D6001C] active:scale-[0.99] text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-xs cursor-pointer disabled:opacity-50"
                    >
                        {submitting ? (
                            <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>Menyimpan Jurnal...</span>
                            </>
                        ) : (
                            <>
                                <Check className="w-4 h-4" />
                                <span>{isEditing ? 'Simpan Pembaruan' : 'Kirim Logbook Sesi Ini'}</span>
                            </>
                        )}
                    </button>
                </div>
            )}

            {/* ── MODAL: PRATINJAU MODUL AJAR ── */}
            {previewMaterialModal && (
                <div
                    className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
                    onClick={() => setPreviewMaterialModal(null)}
                >
                    <div
                        className="bg-white rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-neutral-200 animate-in fade-in zoom-in-95 duration-150"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="p-4 border-b border-neutral-200 flex items-center justify-between gap-3 bg-neutral-50/80">
                            <div className="min-w-0">
                                <h3 className="text-sm sm:text-base font-bold text-neutral-900 truncate">
                                    {previewMaterialModal.title}
                                </h3>
                                <p className="text-[11px] text-neutral-500">
                                    Pengajar: {previewMaterialModal.teacherName}
                                </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                                {previewMaterialModal.contentUrl && (
                                    <a
                                        href={getStorageUrl(previewMaterialModal.contentUrl)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="h-8 px-3 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                                    >
                                        <Download className="w-3.5 h-3.5" />
                                        <span className="hidden sm:inline">Buka Dokumen</span>
                                    </a>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setPreviewMaterialModal(null)}
                                    className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 hover:bg-neutral-200 transition-colors cursor-pointer"
                                    title="Tutup Pratinjau"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                        </div>

                        <div className="flex-1 bg-neutral-100 p-2 sm:p-4 min-h-[400px] flex items-center justify-center overflow-auto">
                            {previewMaterialModal.contentUrl ? (
                                <iframe
                                    src={getStorageUrl(previewMaterialModal.contentUrl)}
                                    className="w-full h-full min-h-[500px] rounded-lg border border-neutral-300 bg-white"
                                    title="Pratinjau Modul"
                                />
                            ) : (
                                <div className="text-center p-8 space-y-2">
                                    <FileText className="w-8 h-8 text-neutral-400 mx-auto" />
                                    <p className="text-xs text-neutral-600">Dokumen modul belum terlampir.</p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* ── MODAL: PRATINJAU FOTO DOKUMENTASI ── */}
            {previewPhotoModal && (
                <div
                    className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
                    onClick={() => setPreviewPhotoModal(null)}
                >
                    <div
                        className="relative max-w-3xl max-h-[90vh] bg-neutral-900 rounded-2xl overflow-hidden shadow-2xl p-2"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <button
                            type="button"
                            onClick={() => setPreviewPhotoModal(null)}
                            className="absolute top-4 right-4 p-2 rounded-full bg-black/60 text-white hover:bg-black/90 transition-colors z-10 cursor-pointer"
                            title="Tutup"
                        >
                            <X className="w-4 h-4" />
                        </button>
                        <Image
                            src={previewPhotoModal}
                            alt="Pratinjau Foto"
                            width={1000}
                            height={800}
                            unoptimized
                            className="max-h-[85vh] w-auto mx-auto object-contain rounded-xl"
                        />
                    </div>
                </div>
            )}

            {/* ── MODAL: KONFIRMASI BERSIHKAN DRAF ── */}
            {showResetConfirm && (
                <div
                    className="fixed inset-0 z-50 bg-black/50 backdrop-blur-2xs flex items-center justify-center p-4"
                    onClick={() => setShowResetConfirm(false)}
                >
                    <div
                        className="bg-white rounded-2xl p-5 max-w-sm w-full space-y-4 shadow-xl border border-neutral-200"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="space-y-1">
                            <h3 className="text-sm font-bold text-neutral-900">Bersihkan Draf?</h3>
                            <p className="text-xs text-neutral-500 leading-relaxed">
                                Seluruh isian teks dan foto yang belum dikirim akan dikosongkan. Tindakan ini tidak dapat dibatalkan.
                            </p>
                        </div>
                        <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                                type="button"
                                onClick={() => setShowResetConfirm(false)}
                                className="px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                            >
                                Batal
                            </button>
                            <button
                                type="button"
                                onClick={clearDraft}
                                className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-xs font-bold text-white cursor-pointer"
                            >
                                Ya, Bersihkan
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
