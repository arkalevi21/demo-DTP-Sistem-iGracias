import type { Competition } from '@/types';

const BIDANG_STOPWORDS = new Set([
    'dan',
    'atau',
    'dtp',
    'bidang',
    'kompetensi',
    'rekayasa',
    'pengembangan',
    'teknologi',
    'sistem',
    'digital',
    'dasar',
    'lanjut',
    'program',
    'studi',
    'keahlian',
    'telkom',
]);

const BIDANG_SYNONYM_GROUPS: Array<{ triggers: string[]; keywords: string[] }> = [
    {
        triggers: ['ui', 'ux', 'ui/ux', 'uiux', 'desain', 'design', 'product', 'produk'],
        keywords: ['ui', 'ux', 'ui/ux', 'uiux', 'figma', 'design', 'desain', 'prototype', 'antarmuka', 'wireframe', 'product design'],
    },
    {
        triggers: ['cyber', 'security', 'keamanan', 'siber', 'ctf', 'forensik'],
        keywords: ['cyber', 'security', 'siber', 'keamanan', 'ctf', 'capture the flag', 'pentest', 'hacking', 'forensik', 'infosec'],
    },
    {
        triggers: ['web', 'frontend', 'backend', 'fullstack', 'software', 'perangkat lunak', 'rpl', 'coding', 'pemrograman', 'app', 'aplikasi'],
        keywords: ['web', 'frontend', 'backend', 'fullstack', 'software', 'app', 'aplikasi', 'hackathon', 'coding', 'pemrograman', 'react', 'next', 'laravel', 'programming'],
    },
    {
        triggers: ['mobile', 'android', 'ios', 'flutter', 'kotlin'],
        keywords: ['mobile', 'android', 'ios', 'flutter', 'kotlin', 'aplikasi mobile', 'app'],
    },
    {
        triggers: ['network', 'jaringan', 'tkj', 'infrastruktur', 'cloud', 'devops', 'optik', 'fiber', 'telko', 'telekomunikasi'],
        keywords: ['network', 'networking', 'jaringan', 'cloud', 'devops', 'infrastruktur', 'fiber', 'optik', 'telko', 'telekomunikasi', 'mikrotik', 'cisco', 'sysadmin'],
    },
    {
        triggers: ['ai', 'data', 'machine learning', 'ml', 'analitik', 'sains data', 'kecerdasan'],
        keywords: ['ai', 'artificial intelligence', 'machine learning', 'data science', 'data analytics', 'llm', 'python', 'nlp', 'computer vision', 'big data'],
    },
    {
        triggers: ['iot', 'internet of things', 'robotik', 'robot', 'embedded', 'elektronika', 'hardware'],
        keywords: ['iot', 'internet of things', 'robotik', 'robot', 'embedded', 'arduino', 'esp32', 'sensor', 'hardware', 'mekatronika'],
    },
    {
        triggers: ['game', 'multimedia', 'animasi', 'dkv', 'grafis', 'kreatif'],
        keywords: ['game', 'unity', 'unreal', '3d', 'animasi', 'multimedia', 'grafis', 'video', 'esports', 'game dev'],
    },
    {
        triggers: ['bisnis', 'business', 'startup', 'entrepreneur', 'kewirausahaan', 'marketing'],
        keywords: ['business', 'bisnis', 'pitch', 'pitching', 'startup', 'entrepreneur', 'kewirausahaan', 'digital marketing', 'plan'],
    },
];

function escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeText(value?: string | null): string {
    return (value || '').toLowerCase().trim();
}

function hasKeywordMatch(haystack: string, keyword: string): boolean {
    if (!haystack || !keyword) return false;
    const escaped = escapeRegExp(keyword.trim().toLowerCase());
    const regex = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i');
    return regex.test(haystack);
}

/**
 * Mengekstrak kata kunci relevan dari nama/kode bidang kompetensi DTP untuk pencocokan info lomba.
 */
export function getBidangKeywords(bidangName?: string | null, bidangCode?: string | null): string[] {
    const combined = `${normalizeText(bidangName)} ${normalizeText(bidangCode)}`.trim();
    if (!combined) return [];

    const collected = new Set<string>();

    // Token langsung dari nama dan kode bidang (>= 2 huruf untuk kode/singkatan populer seperti AI/UI/UX/IoT)
    const rawTokens = combined.split(/[^a-z0-9/+]+/).filter(Boolean);
    for (const token of rawTokens) {
        if (BIDANG_STOPWORDS.has(token)) continue;
        if (token.length >= 3 || token === 'ai' || token === 'ui' || token === 'ux' || token === 'ml' || token === 'vr' || token === 'ar') {
            collected.add(token);
        }
    }

    // Padanan domain kompetisi berdasarkan kelompok keahlian
    for (const group of BIDANG_SYNONYM_GROUPS) {
        if (group.triggers.some((trigger) => hasKeywordMatch(combined, trigger))) {
            for (const kw of group.keywords) {
                collected.add(kw);
            }
        }
    }

    return Array.from(collected);
}

/**
 * Mengecek apakah sebuah kompetisi relevan dengan bidang keahlian pengguna.
 */
export function matchesCompetitionBidang(
    competition: Pick<Competition, 'title' | 'judul_lomba' | 'description' | 'deskripsi' | 'tags'>,
    bidangName?: string | null,
    bidangCode?: string | null
): boolean {
    const keywords = getBidangKeywords(bidangName, bidangCode);
    if (keywords.length === 0) return false;

    const haystack = [
        competition.title,
        competition.judul_lomba,
        competition.description,
        competition.deskripsi,
        ...(Array.isArray(competition.tags) ? competition.tags : []),
    ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

    return keywords.some((kw) => hasKeywordMatch(haystack, kw));
}

/**
 * Mengurutkan daftar kompetisi secara stabil dengan memprioritaskan lomba yang sesuai bidang pengguna di urutan teratas.
 */
export function prioritizeCompetitionsByBidang<
    T extends Pick<Competition, 'title' | 'judul_lomba' | 'description' | 'deskripsi' | 'tags'>
>(
    competitions: T[],
    bidangName?: string | null,
    bidangCode?: string | null
): Array<T & { isRelevantBidang: boolean }> {
    const relevant: Array<T & { isRelevantBidang: boolean }> = [];
    const others: Array<T & { isRelevantBidang: boolean }> = [];

    for (const item of competitions) {
        const isRelevant = matchesCompetitionBidang(item, bidangName, bidangCode);
        const annotated = { ...item, isRelevantBidang: isRelevant };
        if (isRelevant) {
            relevant.push(annotated);
        } else {
            others.push(annotated);
        }
    }

    return [...relevant, ...others];
}

export type TingkatKey = 'internasional' | 'nasional' | 'provinsi' | 'kabupaten_kota' | 'sekolah';

export const TINGKAT_OPTIONS: Array<{ value: TingkatKey; label: string }> = [
    { value: 'sekolah', label: 'Tingkat Sekolah' },
    { value: 'kabupaten_kota', label: 'Kota / Kabupaten' },
    { value: 'provinsi', label: 'Tingkat Provinsi' },
    { value: 'nasional', label: 'Tingkat Nasional' },
    { value: 'internasional', label: 'Tingkat Internasional' },
];

export function formatTingkatLabel(val?: string | null): string {
    if (!val) return 'Nasional';
    const s = val.toLowerCase();
    if (s.includes('kab') || s.includes('kota')) return 'Kota / Kabupaten';
    if (s.includes('sek')) return 'Sekolah';
    if (s.includes('prov')) return 'Provinsi';
    if (s.includes('inter')) return 'Internasional';
    return 'Nasional';
}

const TINGKAT_ORDER: Array<{ key: TingkatKey; label: string }> = [
    { key: 'internasional', label: 'Internasional' },
    { key: 'nasional', label: 'Nasional' },
    { key: 'provinsi', label: 'Provinsi' },
    { key: 'kabupaten_kota', label: 'Kota / Kab' },
    { key: 'sekolah', label: 'Sekolah' },
];

export function normalizeTingkatKey(val?: string | null): TingkatKey {
    const s = normalizeText(val);
    if (s.includes('inter')) return 'internasional';
    if (s.includes('prov')) return 'provinsi';
    if (s.includes('kab') || s.includes('kota')) return 'kabupaten_kota';
    if (s.includes('sek')) return 'sekolah';
    return 'nasional';
}

export function summarizePrestasiLevels(
    items: Array<{ tingkat_lomba?: string; tingkat?: string }>
): Array<{ key: TingkatKey; label: string; count: number }> {
    const counts = new Map<TingkatKey, number>();
    for (const item of items) {
        const key = normalizeTingkatKey(item.tingkat_lomba || item.tingkat);
        counts.set(key, (counts.get(key) || 0) + 1);
    }

    return TINGKAT_ORDER.map((lvl) => ({
        key: lvl.key,
        label: lvl.label,
        count: counts.get(lvl.key) || 0,
    })).filter((lvl) => lvl.count > 0);
}

export function summarizePrestasiByBidang(
    items: Array<{ siswa_bidang_id?: string | null; siswa_bidang_name?: string }>,
    resolveBidangName: (bidangId?: string | null, rawName?: string) => string
): Array<{ key: string; label: string; count: number }> {
    const buckets = new Map<string, { label: string; count: number }>();

    for (const item of items) {
        const label = resolveBidangName(item.siswa_bidang_id, item.siswa_bidang_name).trim();
        if (!label) continue;
        const key = item.siswa_bidang_id ? String(item.siswa_bidang_id) : label.toLowerCase();
        const current = buckets.get(key);
        buckets.set(key, {
            label,
            count: (current?.count || 0) + 1,
        });
    }

    return Array.from(buckets.entries())
        .map(([key, value]) => ({ key, label: value.label, count: value.count }))
        .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'id'));
}

export function isImageCertificateUrl(url?: string | null): boolean {
    if (!url) return false;
    const clean = url.split('?')[0].split('#')[0].trim().toLowerCase();
    return /\.(png|jpe?g|webp|gif)$/.test(clean);
}
