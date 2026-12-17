import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    computeStudentAssessmentSummary,
    formatAccumulationModeLabel,
    formatMappingCategoryLabel,
} from '../assessmentAccumulation.ts';

describe('assessmentAccumulation', () => {
    it('returns unassessed when there are no assessment entries', () => {
        const res = computeStudentAssessmentSummary([]);
        assert.equal(res.combined.mode, 'unassessed');
        assert.equal(res.combined.category, 'belum_dipetakan');
        assert.equal(res.combined.score, null);
    });

    it('uses internal_only when only Guru Internal has assessed', () => {
        const res = computeStudentAssessmentSummary([
            {
                capaian_kompetensi: 'pendampingan',
                status_portofolio: 'belum',
                pengajar_role: 'pengajar_internal',
            },
        ]);
        assert.equal(res.internal.average_score, 1);
        assert.equal(res.internal.category, 'slow');
        assert.equal(res.combined.mode, 'internal_only');
        assert.equal(res.combined.category, 'slow');
    });

    it('combines internal and industry averages equally at 50:50 regardless of session count', () => {
        const res = computeStudentAssessmentSummary([
            {
                capaian_kompetensi: 'pendampingan',
                status_portofolio: 'belum',
                pengajar_role: 'pengajar_internal',
            },
            {
                capaian_kompetensi: 'pendampingan',
                status_portofolio: 'belum',
                pengajar_role: 'pengajar_internal',
            },
            {
                capaian_kompetensi: 'tercapai',
                status_portofolio: 'selesai',
                pengajar_role: 'pengajar_industri',
            },
        ]);
        assert.equal(res.internal.count, 2);
        assert.equal(res.internal.average_score, 1);
        assert.equal(res.industry.count, 1);
        assert.equal(res.industry.average_score, 3);
        assert.equal(res.combined.mode, 'combined_50_50');
        assert.equal(res.combined.score, 2);
        assert.equal(res.combined.category, 'middle');
        assert.equal(formatMappingCategoryLabel(res.combined.category), 'Sesuai Target');
        assert.equal(formatAccumulationModeLabel(res), 'Gabungan 50% Guru Internal + 50% Mentor Industri');
    });

    it('reaches fast when internal is middle (2.0) and industry is fast (3.0) -> 2.5', () => {
        const res = computeStudentAssessmentSummary([
            {
                capaian_kompetensi: 'tercapai',
                status_portofolio: 'proses',
                pengajar_role: 'pengajar_internal',
            },
            {
                capaian_kompetensi: 'tercapai',
                status_portofolio: 'selesai',
                pengajar_role: 'pengajar_industri',
            },
        ]);
        assert.equal(res.combined.score, 2.5);
        assert.equal(res.combined.category, 'fast');
    });
});
