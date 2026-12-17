import { LogbookEntryDTO } from '@/services/logbookService';
import { Material } from '@/types';

export function getTopicChipsForBidang(bidangName?: string | null): string[] {
    const lower = (bidangName || '').toLowerCase();

    if (
        lower.includes('jaringan') ||
        lower.includes('network') ||
        lower.includes('cyber') ||
        lower.includes('telko') ||
        lower.includes('fiber') ||
        lower.includes('cloud') ||
        lower.includes('sistem')
    ) {
        return ['Lab Jaringan', 'Konfigurasi', 'Troubleshooting', 'Topologi', 'Pengujian'];
    }

    if (
        lower.includes('web') ||
        lower.includes('software') ||
        lower.includes('mobile') ||
        lower.includes('app') ||
        lower.includes('game') ||
        lower.includes('rpl') ||
        lower.includes('program')
    ) {
        return ['Frontend UI', 'Backend API', 'Database', 'Debugging', 'Integrasi Fitur'];
    }

    if (
        lower.includes('ui') ||
        lower.includes('ux') ||
        lower.includes('desain') ||
        lower.includes('design') ||
        lower.includes('multimedia') ||
        lower.includes('grafis') ||
        lower.includes('dkv')
    ) {
        return ['Wireframe', 'Prototipe', 'Design System', 'Revisi Aset', 'User Flow'];
    }

    if (
        lower.includes('data') ||
        lower.includes('ai') ||
        lower.includes('iot') ||
        lower.includes('robot') ||
        lower.includes('elektr')
    ) {
        return ['Analisis Data', 'Model / Logika', 'Sensor & Rangkaian', 'Kalibrasi', 'Visualisasi'];
    }

    return ['Praktik Modul', 'Eksplorasi', 'Proyek Tim', 'Debugging', 'Review Mentor'];
}

export interface UnifiedSessionItem {
    id: string;
    date: string;
    monthKey: string;
    monthLabel: string;
    formattedDate: string;
    material: Material | null;
    logbook: LogbookEntryDTO | null;
    isToday: boolean;
    isFuture: boolean;
}

export function extractFileNameFromDataUrl(url?: string | null): string {
    if (!url) return 'berkas_praktik';
    const hashMatch = url.match(/#filename=([^&]+)/i);
    if (hashMatch) {
        try {
            return decodeURIComponent(hashMatch[1]);
        } catch {
            return hashMatch[1];
        }
    }
    const cleanPath = url.split('?')[0].split('#')[0];
    const seg = cleanPath.split('/').pop();
    return seg && seg.includes('.') ? seg : 'berkas_praktik';
}

export function getArtifactMeta(url?: string | null) {
    if (!url) return null;
    const lower = url.toLowerCase();

    if (lower.startsWith('data:image/') || /\.(jpg|jpeg|png|webp|gif)($|\?)/i.test(lower)) {
        return { label: 'Foto Praktik Lab', isPhoto: true, color: 'bg-white text-emerald-700 border-emerald-300' };
    }
    if (
        lower.startsWith('data:application/') ||
        lower.startsWith('data:text/') ||
        /\.(pdf|zip|rar|doc|docx|sql|pkt|pptx|xlsx|csv|txt)($|\?|#)/i.test(lower)
    ) {
        const fname = extractFileNameFromDataUrl(url);
        return {
            label: `Berkas: ${fname}`,
            isFile: true,
            fileName: fname,
            color: 'bg-white text-neutral-800 border-neutral-300',
        };
    }
    if (lower.includes('/storage/')) {
        return { label: 'Foto Praktik Lab', isPhoto: true, color: 'bg-white text-emerald-700 border-emerald-300' };
    }
    if (lower.includes('github.com')) {
        return { label: 'GitHub Repo', isRepo: true, color: 'bg-neutral-900 text-white border-neutral-800' };
    }
    if (lower.includes('figma.com')) {
        return { label: 'Figma Project', color: 'bg-white text-purple-700 border-purple-300' };
    }
    if (lower.includes('drive.google.com') || lower.includes('docs.google.com')) {
        return { label: 'Google Drive', color: 'bg-white text-blue-700 border-blue-300' };
    }
    if (lower.includes('gitlab.com')) {
        return { label: 'GitLab Repo', color: 'bg-white text-amber-700 border-amber-300' };
    }
    if (lower.includes('youtube.com') || lower.includes('youtu.be')) {
        return { label: 'Video Demo', color: 'bg-white text-[#D6001C] border-red-300' };
    }
    return { label: 'Tautan Portofolio', color: 'bg-white text-neutral-700 border-neutral-300' };
}

export interface StructuredLogbookParts {
    capaian: string;
    kendala: string;
    solusi: string;
    refleksi: string;
}

export function parseStructuredReflection(text?: string | null): StructuredLogbookParts {
    if (!text) return { capaian: '', kendala: '', solusi: '', refleksi: '' };
    const capaianMatch = text.match(
        /\[Capaian\]\s*([\s\S]*?)(?=\[(?:Kendala(?:\s*&\s*Diskusi)?|Solusi|Refleksi)\]|$)/i
    );
    const kendalaMatch = text.match(
        /\[Kendala(?:\s*&\s*Diskusi)?\]\s*([\s\S]*?)(?=\[(?:Solusi|Refleksi)\]|$)/i
    );
    const solusiMatch = text.match(/\[Solusi\]\s*([\s\S]*?)(?=\[Refleksi\]|$)/i);
    const refleksiMatch = text.match(/\[Refleksi\]\s*([\s\S]*$)/i);

    if (capaianMatch || kendalaMatch || solusiMatch || refleksiMatch) {
        return {
            capaian: (capaianMatch ? capaianMatch[1] : '').trim(),
            kendala: (kendalaMatch ? kendalaMatch[1] : '').trim(),
            solusi: (solusiMatch ? solusiMatch[1] : '').trim(),
            refleksi: (refleksiMatch ? refleksiMatch[1] : '').trim(),
        };
    }
    return { capaian: text.trim(), kendala: '', solusi: '', refleksi: '' };
}

export function buildStructuredReflection(parts: StructuredLogbookParts): string {
    const sections: string[] = [];
    if (parts.capaian.trim()) sections.push(`[Capaian] ${parts.capaian.trim()}`);
    if (parts.kendala.trim()) sections.push(`[Kendala] ${parts.kendala.trim()}`);
    if (parts.solusi.trim()) sections.push(`[Solusi] ${parts.solusi.trim()}`);
    if (parts.refleksi.trim()) sections.push(`[Refleksi] ${parts.refleksi.trim()}`);
    return sections.join('\n\n');
}

export function formatLogbookSubmitTime(iso?: string | null): string | null {
    if (!iso) return null;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    const datePart = d.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    });
    const timePart = d.toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
    });
    return `${datePart}, ${timePart} WIB`;
}

export function hasDistinctUpdatedTime(createdAt?: string | null, updatedAt?: string | null): boolean {
    if (!createdAt || !updatedAt) return false;
    const c = Date.parse(createdAt);
    const u = Date.parse(updatedAt);
    if (Number.isNaN(c) || Number.isNaN(u)) return false;
    return Math.abs(u - c) >= 60_000;
}
