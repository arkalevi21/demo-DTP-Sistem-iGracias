import { generateMonthOptions } from '@/utils/dateHelpers';

export type JurnalTab = 'quick' | 'asesmen';

export const ASESMEN_PERIODS = (() => {
    const months = generateMonthOptions(3, 0).reverse().map((m, idx) => ({
        key: m.code,
        label: idx === 0 ? `Bulan Ini (${m.label})` : m.label,
    }));
    const nowYear = new Date().getFullYear();
    return [
        ...months,
        { key: 'sem-ganjil', label: `Semester Ganjil ${nowYear}/${nowYear + 1}` },
        { key: 'sem-genap', label: `Semester Genap ${nowYear - 1}/${nowYear}` },
    ];
})();

export interface CompletedSessionSummary {
    modul?: string;
    waktu_mulai?: string;
    waktu_selesai?: string;
    total_siswa?: number;
    hadir_count?: number;
    materi?: { judul_materi?: string };
    ringkasan_jurnal?: string;
    catatan?: string;
    [key: string]: unknown;
}
