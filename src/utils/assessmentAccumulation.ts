import type { KategoriMapping, StudentAssessmentSummary } from '@/types';

export interface AssessmentItemInput {
    capaian_kompetensi?: string;
    status_portofolio?: string;
    pengajar_role?: string;
    is_perlu_recovery?: boolean;
}

export function scoreAssessmentFields(capaian: string, portofolio: string): number {
    const c = capaian.trim().toLowerCase();
    const p = portofolio.trim().toLowerCase();
    if (c === 'tercapai' && p === 'selesai') return 3;
    if (c === 'pendampingan' || p === 'belum') return 1;
    return 2;
}

export function categoryFromAccumulatedScore(score: number | null): KategoriMapping {
    if (score === null) return 'belum_dipetakan';
    if (score >= 2.5) return 'fast';
    if (score >= 1.5) return 'middle';
    return 'slow';
}

export function formatMappingCategoryLabel(category?: string | null): string {
    if (category === 'fast') return 'Melampaui Target';
    if (category === 'middle') return 'Sesuai Target';
    if (category === 'slow') return 'Perlu Pendampingan';
    return 'Belum Dinilai';
}

export function formatAccumulationModeLabel(summary?: StudentAssessmentSummary | null): string {
    if (!summary) return 'Belum Dinilai';
    switch (summary.combined.mode) {
        case 'combined_50_50':
            return 'Gabungan 50% Guru Internal + 50% Mentor Industri';
        case 'internal_only':
            return 'Sementara 100% Guru Internal (Menunggu Mentor Industri)';
        case 'industry_only':
            return 'Sementara 100% Mentor Industri (Menunggu Guru Internal)';
        case 'fallback_only':
            return 'Berdasarkan Penilaian Tersedia';
        default:
            return 'Belum Ada Penilaian';
    }
}

export function computeStudentAssessmentSummary(items: AssessmentItemInput[]): StudentAssessmentSummary {
    const internalScores: number[] = [];
    const industryScores: number[] = [];
    const fallbackScores: number[] = [];

    for (const item of items) {
        const score = scoreAssessmentFields(item.capaian_kompetensi || '', item.status_portofolio || '');
        const role = (item.pengajar_role || '').trim().toLowerCase();
        if (role === 'pengajar_internal' || role === 'internal_mentor') {
            internalScores.push(score);
        } else if (role === 'pengajar_industri' || role === 'industry_mentor') {
            industryScores.push(score);
        } else {
            fallbackScores.push(score);
        }
    }

    const round2 = (v: number) => Math.round(v * 100) / 100;
    const avg = (arr: number[]) => (arr.length > 0 ? round2(arr.reduce((a, b) => a + b, 0) / arr.length) : null);

    const internalAvg = avg(internalScores);
    const industryAvg = avg(industryScores);

    let combinedScore: number | null = null;
    let mode: StudentAssessmentSummary['combined']['mode'] = 'unassessed';

    if (internalAvg !== null && industryAvg !== null) {
        combinedScore = round2(internalAvg * 0.5 + industryAvg * 0.5);
        mode = 'combined_50_50';
    } else if (internalAvg !== null) {
        combinedScore = internalAvg;
        mode = 'internal_only';
    } else if (industryAvg !== null) {
        combinedScore = industryAvg;
        mode = 'industry_only';
    } else if (fallbackScores.length > 0) {
        combinedScore = avg(fallbackScores);
        mode = 'fallback_only';
    }

    return {
        internal: {
            count: internalScores.length,
            average_score: internalAvg,
            category: categoryFromAccumulatedScore(internalAvg),
        },
        industry: {
            count: industryScores.length,
            average_score: industryAvg,
            category: categoryFromAccumulatedScore(industryAvg),
        },
        combined: {
            score: combinedScore,
            category: categoryFromAccumulatedScore(combinedScore),
            weight_internal: 50,
            weight_industry: 50,
            mode,
        },
    };
}
