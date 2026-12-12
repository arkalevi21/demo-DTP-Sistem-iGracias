'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { FormNotice } from '@/components/ui/Toast';
import {
    validateUploadFile,
    IMAGE_UPLOAD_EXTENSIONS,
    PRACTICE_FILE_EXTENSIONS,
} from '@/utils/fileValidation';
import { normalizeHttpUrlInput } from '@/utils/urlHelper';
import { logbookService, LogbookEntryDTO } from '@/services/logbookService';
import { materialService } from '@/services/materialService';
import { ApiValidationError, authStorage } from '@/services/apiClient';
import { Material, AppUserDTO } from '@/types';
import {
    buildStructuredReflection,
    getArtifactMeta,
    parseStructuredReflection,
} from '@/components/features/logbook/types';
import { LogbookActiveSession } from '@/components/features/logbook/LogbookActiveSession';
import { LogbookTimelineSection } from '@/components/features/logbook/LogbookTimelineSection';
import { LogbookModals } from '@/components/features/logbook/LogbookModals';

interface SpeechRecognitionAlternativeLike {
    transcript: string;
}

interface SpeechRecognitionResultLike {
    isFinal?: boolean;
    0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
    resultIndex?: number;
    results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
    error?: string;
}

interface SpeechRecognitionInstance {
    lang: string;
    continuous: boolean;
    interimResults: boolean;
    onstart: (() => void) | null;
    onresult: ((event: SpeechRecognitionEventLike) => void) | null;
    onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
    onend: (() => void) | null;
    start: () => void;
    stop: () => void;
    abort?: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

type WindowWithSpeech = Window & {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
};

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

function dataUrlToFile(dataUrl: string, fileName: string): File | null {
    try {
        const parts = dataUrl.split(',');
        if (parts.length < 2) return null;
        const mimeMatch = parts[0].match(/:(.*?);/);
        const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
        const binary = atob(parts[1]);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
        }
        return new File([bytes], fileName, { type: mime });
    } catch {
        return null;
    }
}

function parseIsoDateLocal(dateStr: string): Date {
    const match = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) {
        return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    }
    return new Date(dateStr);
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

    // Mode Edit & Sesi Susulan / Mandiri
    const [isEditing, setIsEditing] = useState(false);
    const [selectedCatchUpDate, setSelectedCatchUpDate] = useState<string | null>(null);

    // Form State Mikro Terstruktur
    const [statusCapaian, setStatusCapaian] = useState<'hijau' | 'kuning' | 'merah'>('hijau');
    const [capaianPraktik, setCapaianPraktik] = useState('');
    const [kendalaPraktik, setKendalaPraktik] = useState('');
    const [solusiPraktik, setSolusiPraktik] = useState('');
    const [refleksiPraktik, setRefleksiPraktik] = useState('');
    const [capaianError, setCapaianError] = useState<string | null>(null);

    // Mode Input Bukti: 'url' (Tautan), 'photo' (Foto Lab), atau 'file' (Berkas Praktik)
    const [buktiType, setBuktiType] = useState<'url' | 'photo' | 'file'>('url');
    const [linkBuktiKarya, setLinkBuktiKarya] = useState('');
    const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
    const [photoFile, setPhotoFile] = useState<File | null>(null);
    const [photoFileName, setPhotoFileName] = useState<string>('');
    const [practiceFileDataUrl, setPracticeFileDataUrl] = useState<string | null>(null);
    const [practiceFile, setPracticeFile] = useState<File | null>(null);
    const [practiceFileName, setPracticeFileName] = useState<string>('');
    const [isCompressingPhoto, setIsCompressingPhoto] = useState(false);

    // Voice-to-Text (Speech Recognition) State
    const [isListeningCapaian, setIsListeningCapaian] = useState(false);
    const [speechSupported, setSpeechSupported] = useState(false);
    const [speechError, setSpeechError] = useState<string | null>(null);
    const [speechInterimText, setSpeechInterimText] = useState('');
    const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
    const speechCommittedRef = useRef(false);
    const speechInterimBufferRef = useRef('');

    // Draf & Modal State
    const [draftRestored, setDraftRestored] = useState(false);
    const [showResetConfirm, setShowResetConfirm] = useState(false);
    const [previewPhotoModal, setPreviewPhotoModal] = useState<string | null>(null);
    const [previewMaterialModal, setPreviewMaterialModal] = useState<Material | null>(null);

    // State Expand Riwayat
    const [expandedIds, setExpandedIds] = useState<Record<string | number, boolean>>({});

    // Filter Riwayat Arsip
    const [filterStatus, setFilterStatus] = useState<'all' | 'hijau' | 'kuning' | 'merah'>('all');
    const [selectedMonthKey, setSelectedMonthKey] = useState<string>('all');
    const [searchQuery, setSearchQuery] = useState('');

    const cameraInputRef = useRef<HTMLInputElement>(null);
    const galleryInputRef = useRef<HTMLInputElement>(null);
    const practiceFileInputRef = useRef<HTMLInputElement>(null);
    const capaianTextareaRef = useRef<HTMLTextAreaElement>(null);

    // Konteks Hari & Tanggal Hari Ini (Real time: Rabu = Internal, Kamis = Industri)
    const today = useMemo(() => new Date(), []);
    const dayOfWeek = today.getDay();
    const todayDateString = today.toLocaleDateString('sv-SE');
    const formattedToday = today.toLocaleDateString('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    });

    const targetDayNumber = scheduleDay === 'Rabu' ? 3 : 4;
    const isTodayActiveSession = dayOfWeek === targetDayNumber;
    const isCatchUpMode = Boolean(selectedCatchUpDate);
    const activeSessionDate = selectedCatchUpDate || todayDateString;
    const formattedActiveSessionDate = useMemo(() => {
        if (!selectedCatchUpDate) return formattedToday;
        return parseIsoDateLocal(selectedCatchUpDate).toLocaleDateString('id-ID', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
        });
    }, [selectedCatchUpDate, formattedToday]);

    const draftKey = `dtp_logbook_draft_${activeSessionDate}`;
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

    // Deteksi Web Speech API & bersihkan saat unmount
    useEffect(() => {
        if (typeof window !== 'undefined') {
            const w = window as WindowWithSpeech;
            const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
            if (SpeechRec) {
                setSpeechSupported(true);
            }
        }
        return () => {
            recognitionRef.current?.abort?.();
        };
    }, []);

    // Resiliensi Offline
    useEffect(() => {
        const handleOnline = async () => {
            if (typeof window === 'undefined') return;
            const pending = localStorage.getItem(offlinePendingKey);
            if (pending) {
                try {
                    const parsed = JSON.parse(pending) as { targetId?: string | number; [key: string]: unknown };
                    setStatusMessage({
                        type: 'info',
                        text: 'Koneksi kembali normal. Menyinkronkan logbook tersimpan...',
                    });
                    const { targetId, ...restPayload } = parsed;
                    if (targetId) {
                        await logbookService.update(targetId, restPayload);
                    } else {
                        await logbookService.store(restPayload);
                    }
                    localStorage.removeItem(offlinePendingKey);
                    setStatusMessage({
                        type: 'success',
                        text: 'Logbook offline berhasil disinkronkan ke server.',
                    });
                    fetchData();
                } catch {
                    setStatusMessage({
                        type: 'error',
                        text: 'Sinkronisasi otomatis logbook offline gagal. Akan dicoba kembali atau Anda dapat mengirim ulang.',
                    });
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
                let loadFailed = false;
                const [lbData, matData] = await Promise.all([
                    logbookService.getAll().catch(() => {
                        loadFailed = true;
                        return [];
                    }),
                    materialService.getAll().catch(() => []),
                ]);
                if (isMounted) {
                    setLogbooks(Array.isArray(lbData) ? lbData : []);
                    setMaterials(Array.isArray(matData) ? matData : []);
                    if (loadFailed) {
                        setStatusMessage({
                            type: 'error',
                            text: 'Gagal memuat riwayat logbook dari server. Periksa koneksi lalu muat ulang halaman.',
                        });
                    }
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
        const filtered = materials.filter(m => String(m.bidang_id || '') === String(bidangId));
        return filtered.length > 0 ? filtered : materials;
    }, [materials, user]);

    // Deteksi Otomatis Jadwal Siswa: utamakan hari mengajar aktual (Kamis/Rabu), lalu profil atau preferensi tersimpan
    useEffect(() => {
        if (dayOfWeek === 4) {
            setScheduleDay('Kamis');
            return;
        }
        if (dayOfWeek === 3) {
            setScheduleDay('Rabu');
            return;
        }
        if (user) {
            const rawDay = String(
                (user as AppUserDTO).jadwal_hari ||
                    (user as AppUserDTO).teaching_day ||
                    (user as AppUserDTO).tipe_sesi ||
                    ''
            ).toLowerCase();
            if (rawDay.includes('kamis') || rawDay.includes('industri')) {
                setScheduleDay('Kamis');
                return;
            }
            if (rawDay.includes('rabu') || rawDay.includes('internal')) {
                setScheduleDay('Rabu');
                return;
            }
        }

        setScheduleDay('Rabu');
    }, [user, dayOfWeek]);

    // Modul Materi Khusus Jalur Siswa (Siswa hanya melihat materi jalurnya sendiri)
    const trackMaterials = useMemo(() => {
        return studentMaterials.filter((m) => {
            if (scheduleDay === 'Rabu') {
                return m.dayOfWeek === 'Rabu' || m.type === 'Internal';
            }
            return m.dayOfWeek === 'Kamis' || m.type === 'Industrial';
        });
    }, [studentMaterials, scheduleDay]);

    // Modul Materi Sesi Aktif (harus cocok tepat dengan tanggal sesi, tanpa fallback diam-diam ke materi lama)
    const todayMaterial = useMemo(() => {
        if (!isTodayActiveSession && !isCatchUpMode) return null;
        return trackMaterials.find((m) => {
            const mDate = m.date || m.tanggal_sesi || '';
            return mDate.startsWith(activeSessionDate);
        }) || null;
    }, [trackMaterials, isTodayActiveSession, isCatchUpMode, activeSessionDate]);

    // Referensi Modul Terdekat jika modul tepat hari ini belum diunggah
    const referenceMaterial = useMemo(() => {
        if (todayMaterial || trackMaterials.length === 0) return null;
        const pastOrCurrent = trackMaterials.filter((m) => {
            const mDate = (m.date || m.tanggal_sesi || '').split('T')[0];
            return !mDate || mDate <= activeSessionDate;
        });
        const candidate = pastOrCurrent[0] || trackMaterials[0] || null;
        if (!candidate) return null;
        const rawDate = (candidate.date || candidate.tanggal_sesi || '').split('T')[0];
        return {
            material: candidate,
            formattedDate: rawDate
                ? parseIsoDateLocal(rawDate).toLocaleDateString('id-ID', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                })
                : 'Tanpa tanggal',
        };
    }, [todayMaterial, trackMaterials, activeSessionDate]);

    // Modul Sesi Berikutnya Khusus untuk Jalur Ini (Persiapan Belajar Mandiri)
    const upcomingMaterialForTrack = useMemo(() => {
        const futureMaterials = trackMaterials.filter(m => {
            const mDate = (m.date || m.tanggal_sesi || '').split('T')[0];
            return mDate >= todayDateString;
        });

        if (futureMaterials.length > 0) return futureMaterials[0];
        return trackMaterials[0] || null;
    }, [trackMaterials, todayDateString]);

    // Identifikasi entri logbook untuk tanggal sesi aktif (hari ini atau tanggal susulan)
    const todayLogbook = useMemo(() => {
        return logbooks.find((lb) => {
            const rawDate = lb.tanggal_kegiatan || lb.tanggal || '';
            return rawDate.startsWith(activeSessionDate);
        }) || null;
    }, [logbooks, activeSessionDate]);

    // Pulihkan draf otomatis
    useEffect(() => {
        if (!todayLogbook && typeof window !== 'undefined') {
            try {
                const saved = localStorage.getItem(draftKey);
                if (saved) {
                    const parsed = JSON.parse(saved);
                    if (
                        parsed.capaianPraktik ||
                        parsed.kendalaPraktik ||
                        parsed.solusiPraktik ||
                        parsed.refleksiPraktik ||
                        parsed.linkBuktiKarya ||
                        parsed.photoDataUrl ||
                        parsed.practiceFileDataUrl
                    ) {
                        setCapaianPraktik(parsed.capaianPraktik || '');
                        setKendalaPraktik(parsed.kendalaPraktik || '');
                        setSolusiPraktik(parsed.solusiPraktik || '');
                        setRefleksiPraktik(parsed.refleksiPraktik || '');
                        setLinkBuktiKarya(parsed.linkBuktiKarya || '');
                        if (parsed.photoDataUrl) {
                            setPhotoDataUrl(parsed.photoDataUrl);
                            setPhotoFileName(parsed.photoFileName || 'Foto Dokumentasi');
                            setBuktiType('photo');
                        } else if (parsed.practiceFileDataUrl) {
                            setPracticeFileDataUrl(parsed.practiceFileDataUrl);
                            setPracticeFileName(parsed.practiceFileName || 'Berkas Praktik');
                            setBuktiType('file');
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
                if (
                    capaianPraktik ||
                    kendalaPraktik ||
                    solusiPraktik ||
                    refleksiPraktik ||
                    linkBuktiKarya ||
                    photoDataUrl ||
                    practiceFileDataUrl ||
                    statusCapaian !== 'hijau'
                ) {
                    localStorage.setItem(draftKey, JSON.stringify({
                        capaianPraktik,
                        kendalaPraktik,
                        solusiPraktik,
                        refleksiPraktik,
                        linkBuktiKarya,
                        photoDataUrl,
                        photoFileName,
                        practiceFileDataUrl,
                        practiceFileName,
                        statusCapaian,
                    }));
                }
            } catch {
                // Abaikan
            }
        }, 350);

        return () => clearTimeout(timer);
    }, [
        capaianPraktik,
        kendalaPraktik,
        solusiPraktik,
        refleksiPraktik,
        linkBuktiKarya,
        photoDataUrl,
        photoFileName,
        practiceFileDataUrl,
        practiceFileName,
        statusCapaian,
        draftKey,
        todayLogbook,
    ]);

    const clearDraft = () => {
        if (typeof window !== 'undefined') {
            localStorage.removeItem(draftKey);
        }
        setCapaianPraktik('');
        setKendalaPraktik('');
        setSolusiPraktik('');
        setRefleksiPraktik('');
        setLinkBuktiKarya('');
        setPhotoDataUrl(null);
        setPhotoFile(null);
        setPhotoFileName('');
        setPracticeFileDataUrl(null);
        setPracticeFile(null);
        setPracticeFileName('');
        setBuktiType('url');
        setStatusCapaian('hijau');
        setDraftRestored(false);
        setShowResetConfirm(false);
    };

    const handleUrlBlur = () => {
        const trimmed = linkBuktiKarya.trim();
        if (!trimmed) return;
        const normalized = normalizeHttpUrlInput(trimmed);
        if (normalized) {
            setLinkBuktiKarya(normalized);
        } else {
            setStatusMessage({
                type: 'error',
                text: 'Format tautan tidak valid. Masukkan URL web yang benar (misal: https://github.com/username/repo).',
            });
        }
    };

    const handleAddTopic = (topic: string) => {
        const prefix = `[${topic}] `;
        if (!capaianPraktik.includes(prefix)) {
            setCapaianPraktik((prev) => (prev ? `${prefix}${prev}` : prefix));
        }
    };

    const mapSpeechErrorMessage = (errorCode?: string): string => {
        switch (errorCode) {
            case 'not-allowed':
                return 'Izin mikrofon ditolak atau koneksi belum HTTPS. Anda tetap bisa pakai ikon mikrofon di keyboard iPhone.';
            case 'service-not-allowed':
                return 'Layanan Dikte Safari diblokir. Aktifkan Dikte di Pengaturan iPhone → Umum → Papan Ketik, atau pakai mic keyboard iPhone.';
            case 'no-speech':
                return 'Suara belum terdeteksi. Coba ketuk Dikte lagi dan bicara lebih dekat.';
            case 'audio-capture':
                return 'Mikrofon tidak terdeteksi atau sedang dipakai aplikasi lain.';
            case 'network':
                return 'Dikte membutuhkan koneksi internet stabil.';
            case 'language-not-supported':
                return 'Bahasa Indonesia tidak didukung di browser ini. Gunakan ikon mic di keyboard perangkat.';
            case 'aborted':
                return '';
            default:
                return 'Dikte browser tidak merespons di perangkat ini. Gunakan ikon mikrofon pada keyboard perangkat.';
        }
    };

    const toggleSpeechRecognition = () => {
        if (!speechSupported) return;

        if (typeof window !== 'undefined' && !window.isSecureContext) {
            setSpeechError('Dikte browser butuh HTTPS (bukan HTTP IP lokal). Gunakan ikon mikrofon di keyboard HP.');
            return;
        }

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

        setSpeechError(null);
        setSpeechInterimText('');
        speechCommittedRef.current = false;
        speechInterimBufferRef.current = '';

        try {
            recognitionRef.current?.abort?.();
        } catch {
            // Abaikan
        }

        try {
            const recognition = new SpeechRec();
            recognition.lang = 'id-ID';
            recognition.continuous = false;
            recognition.interimResults = true;

            recognition.onstart = () => {
                setIsListeningCapaian(true);
            };

            recognition.onresult = (event: SpeechRecognitionEventLike) => {
                const startIdx = event.resultIndex ?? 0;
                let finalChunk = '';
                let interimChunk = '';

                for (let i = startIdx; i < event.results.length; i++) {
                    const result = event.results[i];
                    const transcript = result?.[0]?.transcript || '';
                    if (!transcript) continue;
                    if (result.isFinal) {
                        finalChunk += (finalChunk ? ' ' : '') + transcript.trim();
                    } else {
                        interimChunk += (interimChunk ? ' ' : '') + transcript.trim();
                    }
                }

                if (finalChunk) {
                    speechCommittedRef.current = true;
                    speechInterimBufferRef.current = '';
                    setSpeechInterimText('');
                    setCapaianPraktik((prev) => (prev ? `${prev.trimEnd()} ${finalChunk}` : finalChunk));
                    setCapaianError(null);
                } else if (interimChunk) {
                    speechInterimBufferRef.current = interimChunk;
                    setSpeechInterimText(interimChunk);
                }
            };

            recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
                const msg = mapSpeechErrorMessage(event?.error);
                if (msg) setSpeechError(msg);
                setIsListeningCapaian(false);
                setSpeechInterimText('');
            };

            recognition.onend = () => {
                // Safari iOS terkadang menutup sesi sebelum menandai hasil akhir sebagai isFinal
                if (!speechCommittedRef.current && speechInterimBufferRef.current.trim()) {
                    const fallbackText = speechInterimBufferRef.current.trim();
                    setCapaianPraktik((prev) => (prev ? `${prev.trimEnd()} ${fallbackText}` : fallbackText));
                    setCapaianError(null);
                }
                speechInterimBufferRef.current = '';
                setSpeechInterimText('');
                setIsListeningCapaian(false);
            };

            recognitionRef.current = recognition;
            recognition.start();
        } catch {
            setSpeechError('Gagal memulai dikte suara. Gunakan ikon mikrofon pada keyboard perangkat.');
            setIsListeningCapaian(false);
        }
    };

    const processImageFile = async (file: File) => {
        const fileErr = validateUploadFile(file, {
            allowedExtensions: IMAGE_UPLOAD_EXTENSIONS,
            maxSizeMb: 8,
            label: 'Foto praktik',
        });
        if (fileErr) {
            if (cameraInputRef.current) cameraInputRef.current.value = '';
            if (galleryInputRef.current) galleryInputRef.current.value = '';
            setStatusMessage({
                type: 'error',
                text: fileErr,
            });
            return;
        }

        setIsCompressingPhoto(true);
        try {
            const compressed = await compressImageFile(file);
            const normalizedName = (file.name || 'dokumentasi_praktik.jpg').replace(/\.[^.]+$/, '.jpg');
            const compressedFile = dataUrlToFile(compressed, normalizedName) || file;
            setPhotoDataUrl(compressed);
            setPhotoFile(compressedFile);
            setPhotoFileName(file.name || 'dokumentasi_praktik.jpg');
            setBuktiType('photo');
        } catch {
            setStatusMessage({
                type: 'error',
                text: 'Gagal memproses foto. Pastikan format berkas didukung.',
            });
        } finally {
            setIsCompressingPhoto(false);
        }
    };

    const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        await processImageFile(file);
    };

    const removePhoto = () => {
        setPhotoDataUrl(null);
        setPhotoFile(null);
        setPhotoFileName('');
        if (cameraInputRef.current) cameraInputRef.current.value = '';
        if (galleryInputRef.current) galleryInputRef.current.value = '';
        if (buktiType === 'photo') {
            setLinkBuktiKarya('');
        }
    };

    const handlePracticeFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const fileErr = validateUploadFile(file, {
            allowedExtensions: PRACTICE_FILE_EXTENSIONS,
            maxSizeMb: 5,
            label: 'Berkas praktik',
        });
        if (fileErr) {
            e.target.value = '';
            setStatusMessage({
                type: 'error',
                text: fileErr,
            });
            return;
        }
        setPracticeFile(file);
        setPracticeFileDataUrl(`file://${encodeURIComponent(file.name)}#filename=${encodeURIComponent(file.name)}`);
        setPracticeFileName(file.name);
        setBuktiType('file');
    };

    const removePracticeFile = () => {
        setPracticeFileDataUrl(null);
        setPracticeFile(null);
        setPracticeFileName('');
        if (practiceFileInputRef.current) practiceFileInputRef.current.value = '';
        if (buktiType === 'file') {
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
        text += `Bidang: ${user?.bidang?.nama_bidang || user?.subject || studentMaterials[0]?.subject || 'Bidang Keahlian DTP'}\n`;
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

        if (navigator.clipboard?.writeText) {
            navigator.clipboard
                .writeText(text)
                .then(() => {
                    setStatusMessage({
                        type: 'success',
                        text: 'Ringkasan portofolio berhasil disalin.',
                    });
                    setTimeout(() => setStatusMessage(null), 3000);
                })
                .catch(() => {
                    setStatusMessage({
                        type: 'error',
                        text: 'Gagal menyalin teks ke clipboard. Periksa izin browser Anda.',
                    });
                    setTimeout(() => setStatusMessage(null), 3500);
                });
        } else {
            setStatusMessage({
                type: 'error',
                text: 'Fitur salin otomatis tidak didukung pada browser ini.',
            });
            setTimeout(() => setStatusMessage(null), 3500);
        }
    };

    const startEditing = () => {
        if (!todayLogbook) return;
        const rawStatus = (todayLogbook.status_capaian || '').toLowerCase();
        if (rawStatus.includes('merah')) setStatusCapaian('merah');
        else if (rawStatus.includes('kuning')) setStatusCapaian('kuning');
        else setStatusCapaian('hijau');

        const { capaian, kendala, solusi, refleksi } = parseStructuredReflection(
            todayLogbook.ringkasan_aktivitas || todayLogbook.kegiatan
        );
        setCapaianPraktik(capaian);
        setKendalaPraktik(kendala);
        setSolusiPraktik(solusi);
        setRefleksiPraktik(refleksi);

        const currentLink = todayLogbook.link_bukti_karya || '';
        const artMeta = getArtifactMeta(currentLink);
        if (artMeta?.isPhoto) {
            setPhotoDataUrl(currentLink);
            setPhotoFileName('Dokumentasi Terlampir');
            setBuktiType('photo');
            setLinkBuktiKarya('');
        } else if (artMeta?.isFile) {
            setPracticeFileDataUrl(currentLink);
            setPracticeFileName(artMeta.fileName || 'Berkas Praktik');
            setBuktiType('file');
            setLinkBuktiKarya('');
        } else {
            setLinkBuktiKarya(currentLink);
            setBuktiType('url');
        }

        setIsEditing(true);
        setMobileTab('today');
    };

    const cancelEditing = () => {
        setIsEditing(false);
        setCapaianError(null);
        setStatusMessage(null);
        if (todayLogbook) {
            const st = String(todayLogbook.status_capaian || 'hijau').toLowerCase();
            setStatusCapaian(st.includes('merah') || st === 'red' ? 'merah' : st.includes('kuning') || st === 'yellow' ? 'kuning' : 'hijau');
            const { capaian, kendala, solusi, refleksi } = parseStructuredReflection(
                todayLogbook.ringkasan_aktivitas || todayLogbook.kegiatan
            );
            setCapaianPraktik(capaian);
            setKendalaPraktik(kendala);
            setSolusiPraktik(solusi);
            setRefleksiPraktik(refleksi);
            const currentLink = todayLogbook.link_bukti_karya || '';
            const artMeta = getArtifactMeta(currentLink);
            if (artMeta?.isPhoto) {
                setPhotoDataUrl(currentLink);
                setPhotoFileName('Dokumentasi Terlampir');
                setPracticeFileDataUrl(null);
                setPracticeFileName('');
                setBuktiType('photo');
                setLinkBuktiKarya('');
            } else if (artMeta?.isFile) {
                setPracticeFileDataUrl(currentLink);
                setPracticeFileName(artMeta.fileName || 'Berkas Praktik');
                setPhotoDataUrl(null);
                setPhotoFileName('');
                setBuktiType('file');
                setLinkBuktiKarya('');
            } else {
                setPhotoDataUrl(null);
                setPhotoFileName('');
                setPracticeFileDataUrl(null);
                setPracticeFileName('');
                setLinkBuktiKarya(currentLink);
                setBuktiType('url');
            }
        }
    };

    const handleSelectCatchUpDate = (dateStr: string) => {
        setSelectedCatchUpDate(dateStr);
        setIsEditing(false);
        setCapaianError(null);
        setStatusMessage(null);
        setCapaianPraktik('');
        setKendalaPraktik('');
        setSolusiPraktik('');
        setRefleksiPraktik('');
        setLinkBuktiKarya('');
        setPhotoDataUrl(null);
        setPhotoFile(null);
        setPhotoFileName('');
        setPracticeFileDataUrl(null);
        setPracticeFile(null);
        setPracticeFileName('');
        setStatusCapaian('hijau');
        setMobileTab('today');
        if (typeof window !== 'undefined') {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    };

    // Submit Logbook
    const handleSubmit = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();

        if (!isTodayActiveSession && !isCatchUpMode) {
            setStatusMessage({
                type: 'error',
                text: `Pilih sesi susulan atau catat praktik mandiri terlebih dahulu sebelum mengirim logbook.`,
            });
            return;
        }

        const trimmedCapaian = capaianPraktik.trim();
        if (!trimmedCapaian) {
            setCapaianError('Hasil praktikum wajib diisi sebelum mengirim.');
            capaianTextareaRef.current?.focus();
            return;
        }
        setCapaianError(null);

        const hasExtras = Boolean(kendalaPraktik.trim() || solusiPraktik.trim() || refleksiPraktik.trim());
        const fullSummary = hasExtras
            ? buildStructuredReflection({
                  capaian: trimmedCapaian,
                  kendala: kendalaPraktik.trim(),
                  solusi: solusiPraktik.trim(),
                  refleksi: refleksiPraktik.trim(),
              })
            : trimmedCapaian;

        let selectedFile: File | null = null;
        if (buktiType === 'photo' && photoFile) {
            selectedFile = photoFile;
        } else if (buktiType === 'file' && practiceFile) {
            selectedFile = practiceFile;
        }

        let finalLink =
            buktiType === 'photo' && photoDataUrl && !selectedFile
                ? photoDataUrl
                : buktiType === 'file' && practiceFileDataUrl && !selectedFile
                ? practiceFileDataUrl
                : buktiType === 'url'
                ? linkBuktiKarya.trim()
                : '';
        if (buktiType === 'url' && finalLink) {
            const normalizedUrl = normalizeHttpUrlInput(finalLink);
            if (!normalizedUrl) {
                setStatusMessage({
                    type: 'error',
                    text: 'Tautan bukti karya tidak valid. Gunakan URL http:// atau https:// yang benar (misal: https://github.com/nama/repo).',
                });
                return;
            }
            finalLink = normalizedUrl;
            setLinkBuktiKarya(finalLink);
        }

        setSubmitting(true);
        setStatusMessage(null);

        const payloadData = {
            ...(todayMaterial?.id ? { materi_id: String(todayMaterial.id) } : {}),
            tanggal_kegiatan: activeSessionDate,
            ringkasan_aktivitas: fullSummary,
            kendala: kendalaPraktik.trim() || undefined,
            solusi: solusiPraktik.trim() || undefined,
            refleksi: refleksiPraktik.trim() || undefined,
            status_capaian: statusCapaian,
            link_bukti_karya: selectedFile ? undefined : finalLink || undefined,
            bukti_file: selectedFile || undefined,
        };

        try {
            if (todayLogbook?.id_logbook || todayLogbook?.id) {
                const targetId = todayLogbook.id_logbook || todayLogbook.id;
                await logbookService.update(targetId, payloadData);
                setStatusMessage({
                    type: 'success',
                    text: 'Logbook berhasil diperbarui.',
                });
            } else {
                await logbookService.store(payloadData);
                setStatusMessage({
                    type: 'success',
                    text: isCatchUpMode
                        ? `Logbook sesi ${formattedActiveSessionDate} berhasil disimpan.`
                        : 'Logbook hari ini berhasil disimpan.',
                });
            }

            if (typeof window !== 'undefined') {
                localStorage.removeItem(draftKey);
                localStorage.removeItem(offlinePendingKey);
            }
            setIsEditing(false);
            setDraftRestored(false);
            if (isCatchUpMode && selectedCatchUpDate !== todayDateString) {
                setSelectedCatchUpDate(null);
            }
            fetchData();
        } catch (err: unknown) {
            if (err instanceof ApiValidationError) {
                const firstFieldError = Object.values(err.errors || {}).flat()[0];
                const serverMsg = firstFieldError || err.message || 'Data logbook ditolak oleh server.';
                setStatusMessage({
                    type: 'error',
                    text: serverMsg,
                });
            } else {
                const rawMsg = err instanceof Error ? err.message : '';
                const lowerMsg = rawMsg.toLowerCase();
                const isNetworkFailure =
                    (typeof navigator !== 'undefined' && !navigator.onLine) ||
                    lowerMsg.includes('failed to fetch') ||
                    lowerMsg.includes('networkerror') ||
                    lowerMsg.includes('load failed') ||
                    lowerMsg.includes('network request failed') ||
                    lowerMsg.includes('jaringan');

                if (isNetworkFailure && typeof window !== 'undefined') {
                    const targetId = todayLogbook?.id_logbook || todayLogbook?.id;
                    const offlineSafePayload = {
                        ...payloadData,
                        bukti_file: undefined,
                        ...(buktiType === 'photo' && photoDataUrl && photoDataUrl.length <= 60000
                            ? { link_bukti_karya: photoDataUrl }
                            : {}),
                    };
                    localStorage.setItem(
                        offlinePendingKey,
                        JSON.stringify(targetId ? { ...offlineSafePayload, targetId } : offlineSafePayload)
                    );
                    setStatusMessage({
                        type: 'info',
                        text: 'Jaringan terputus. Data disimpan di perangkat dan otomatis terkirim saat online.',
                    });
                    setIsEditing(false);
                } else {
                    setStatusMessage({
                        type: 'error',
                        text: rawMsg || 'Gagal menyimpan logbook ke server. Silakan coba lagi.',
                    });
                }
            }
        } finally {
            setSubmitting(false);
            setTimeout(() => setStatusMessage(null), 5000);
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
            const dateObj = parseIsoDateLocal(dateStr);
            const formattedDate = dateObj.toLocaleDateString('id-ID', {
                weekday: 'long',
                day: 'numeric',
                month: 'short',
                year: 'numeric',
            });
            const monthKey = dateStr.slice(0, 7);
            const monthLabel = dateObj.toLocaleDateString('id-ID', {
                month: 'long',
                year: 'numeric',
            });

            return {
                id: dateStr,
                date: dateStr,
                monthKey,
                monthLabel,
                formattedDate,
                material: matchedMat,
                logbook: matchedLb,
                isToday: dateStr === todayDateString,
                isFuture: dateStr > todayDateString,
            };
        });
    }, [trackMaterials, logbooks, todayDateString]);

    const monthOptions = useMemo(() => {
        const map = new Map<string, string>();
        unifiedSessions.forEach((s) => {
            if (!map.has(s.monthKey)) {
                map.set(s.monthKey, s.monthLabel);
            }
        });
        return Array.from(map.entries()).map(([key, label]) => ({ key, label }));
    }, [unifiedSessions]);

    // Filter Linimasa Sesi
    const filteredSessions = useMemo(() => {
        return unifiedSessions.filter((item) => {
            if (selectedMonthKey !== 'all' && item.monthKey !== selectedMonthKey) {
                return false;
            }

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
    }, [unifiedSessions, selectedMonthKey, filterStatus, searchQuery]);

    const liveArtifactMeta = useMemo(() => {
        if (buktiType === 'photo' && photoDataUrl) {
            return { label: 'Foto Siap Dilampirkan', isPhoto: true, color: 'bg-white text-emerald-700 border-emerald-300' };
        }
        if (buktiType === 'file' && practiceFileDataUrl) {
            return {
                label: `Berkas: ${practiceFileName}`,
                isFile: true,
                fileName: practiceFileName,
                color: 'bg-white text-neutral-800 border-neutral-300',
            };
        }
        return getArtifactMeta(linkBuktiKarya);
    }, [linkBuktiKarya, photoDataUrl, practiceFileDataUrl, practiceFileName, buktiType]);

    const conductedCount = useMemo(
        () => unifiedSessions.filter((s) => !s.isFuture).length,
        [unifiedSessions]
    );

    const bidangName = user?.bidang?.nama_bidang || user?.subject || todayMaterial?.subject || upcomingMaterialForTrack?.subject;

    return (
        <div className="w-full max-w-[1680px] mx-auto space-y-4 sm:space-y-5 pb-20 sm:pb-16">
            {/* ── 1. HEADER HALAMAN ── */}
            <div className="pt-1 space-y-3">
                {/* Desktop Header + Progress Strip (pada mobile judul & tombol kembali tampil di TopHeader app bar) */}
                <div className="hidden md:flex flex-row items-end justify-between gap-4 pb-3 border-b border-neutral-200/80">
                    <div>
                        <h1 className="text-2xl sm:text-3xl font-extrabold text-neutral-900 tracking-tight">
                            Sesi &amp; Logbook Praktikum
                        </h1>
                        <p className="text-xs text-neutral-500 mt-0.5">
                            {formattedToday} · Jadwal rutin setiap {scheduleDay}
                        </p>
                    </div>

                    <div className="flex items-center gap-4 text-xs">
                        <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-neutral-900 text-sm">
                                {stats.total}{conductedCount > 0 ? `/${conductedCount}` : ''}
                            </span>
                            <span className="text-neutral-500">Terisi</span>
                        </div>
                        <div className="h-4 w-px bg-neutral-200" />
                        <div className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-emerald-500" />
                            <span className="font-mono font-bold text-neutral-900">{stats.green}</span>
                            <span className="text-neutral-500">Tuntas</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-amber-500" />
                            <span className="font-mono font-bold text-neutral-900">{stats.yellow}</span>
                            <span className="text-neutral-500">Proses</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-[#D6001C]" />
                            <span className="font-mono font-bold text-neutral-900">{stats.red}</span>
                            <span className="text-neutral-500">Butuh Arahan</span>
                        </div>
                    </div>
                </div>

                {/* Mobile View Switcher */}
                <div className="flex md:hidden p-1 bg-neutral-100 rounded-xl border border-neutral-200/80 -mt-1">
                    <button
                        type="button"
                        onClick={() => setMobileTab('today')}
                        className={`flex-1 min-h-[40px] py-2 text-[13px] font-bold rounded-lg transition-all text-center ${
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
                        className={`flex-1 min-h-[40px] py-2 text-[13px] font-bold rounded-lg transition-all text-center ${
                            mobileTab === 'archive'
                                ? 'bg-white text-neutral-900 shadow-2xs'
                                : 'text-neutral-500 hover:text-neutral-900'
                        }`}
                    >
                        Riwayat ({unifiedSessions.length})
                    </button>
                </div>
            </div>

            {/* Alert Status Global (Bersih tanpa latar pastel) */}
            {statusMessage && (
                <FormNotice
                    variant={statusMessage.type}
                    onClose={() => setStatusMessage(null)}
                >
                    {statusMessage.text}
                </FormNotice>
            )}

            {/* ── 2. SEKSI UTAMA: SESI AKTIF / SUSULAN ATAU INFO JADWAL ── */}
            <LogbookActiveSession
                mobileTab={mobileTab}
                isTodayActiveSession={isTodayActiveSession}
                isCatchUpMode={isCatchUpMode}
                formattedActiveSessionDate={formattedActiveSessionDate}
                onExitCatchUpMode={() => setSelectedCatchUpDate(null)}
                onStartManualTodaySession={() => handleSelectCatchUpDate(todayDateString)}
                todayLogbook={todayLogbook}
                isEditing={isEditing}
                startEditing={startEditing}
                cancelEditing={cancelEditing}
                todayMaterial={todayMaterial}
                referenceMaterial={referenceMaterial}
                bidangName={bidangName}
                user={user}
                statusCapaian={statusCapaian}
                setStatusCapaian={setStatusCapaian}
                capaianPraktik={capaianPraktik}
                setCapaianPraktik={(val) => {
                    setCapaianPraktik(val);
                    if (capaianError && val.trim()) setCapaianError(null);
                }}
                capaianError={capaianError}
                capaianTextareaRef={capaianTextareaRef}
                kendalaPraktik={kendalaPraktik}
                setKendalaPraktik={setKendalaPraktik}
                solusiPraktik={solusiPraktik}
                setSolusiPraktik={setSolusiPraktik}
                refleksiPraktik={refleksiPraktik}
                setRefleksiPraktik={setRefleksiPraktik}
                speechSupported={speechSupported}
                isListeningCapaian={isListeningCapaian}
                speechError={speechError}
                speechInterimText={speechInterimText}
                toggleSpeechRecognition={toggleSpeechRecognition}
                handleAddTopic={handleAddTopic}
                buktiType={buktiType}
                setBuktiType={setBuktiType}
                cameraInputRef={cameraInputRef}
                galleryInputRef={galleryInputRef}
                practiceFileInputRef={practiceFileInputRef}
                handlePhotoUpload={handlePhotoUpload}
                handlePhotoFile={processImageFile}
                handlePracticeFileUpload={handlePracticeFileUpload}
                photoDataUrl={photoDataUrl}
                photoFileName={photoFileName}
                removePhoto={removePhoto}
                practiceFileDataUrl={practiceFileDataUrl}
                practiceFileName={practiceFileName}
                removePracticeFile={removePracticeFile}
                isCompressingPhoto={isCompressingPhoto}
                linkBuktiKarya={linkBuktiKarya}
                setLinkBuktiKarya={setLinkBuktiKarya}
                handleUrlBlur={handleUrlBlur}
                liveArtifactMeta={liveArtifactMeta}
                draftRestored={draftRestored}
                submitting={submitting}
                handleSubmit={handleSubmit}
                nextSessionInfo={nextSessionInfo}
                scheduleDay={scheduleDay}
                upcomingMaterialForTrack={upcomingMaterialForTrack}
                onOpenPreviewMaterial={setPreviewMaterialModal}
                onOpenPreviewPhoto={setPreviewPhotoModal}
                onOpenResetConfirm={() => setShowResetConfirm(true)}
            />

            {/* ── 3. SEKSI ARSIP: RIWAYAT PRAKTIKUM & MODUL ── */}
            <LogbookTimelineSection
                mobileTab={mobileTab}
                unifiedSessions={unifiedSessions}
                logbooks={logbooks}
                filteredSessions={filteredSessions}
                loading={loading}
                searchQuery={searchQuery}
                setSearchQuery={setSearchQuery}
                filterStatus={filterStatus}
                setFilterStatus={setFilterStatus}
                selectedMonthKey={selectedMonthKey}
                setSelectedMonthKey={setSelectedMonthKey}
                monthOptions={monthOptions}
                stats={stats}
                expandedIds={expandedIds}
                toggleExpand={toggleExpand}
                onCopyPortfolioSummary={handleCopyPortfolioSummary}
                onSelectCatchUpDate={handleSelectCatchUpDate}
                onOpenPreviewMaterial={setPreviewMaterialModal}
                onOpenPreviewPhoto={setPreviewPhotoModal}
            />

            <LogbookModals
                previewMaterialModal={previewMaterialModal}
                onCloseMaterial={() => setPreviewMaterialModal(null)}
                previewPhotoModal={previewPhotoModal}
                onClosePhoto={() => setPreviewPhotoModal(null)}
                showResetConfirm={showResetConfirm}
                onCloseReset={() => setShowResetConfirm(false)}
                onConfirmReset={clearDraft}
            />
        </div>
    );
}
