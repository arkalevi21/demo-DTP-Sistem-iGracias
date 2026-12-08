import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
    getBidangKeywords,
    isImageCertificateUrl,
    matchesCompetitionBidang,
    normalizeTingkatKey,
    prioritizeCompetitionsByBidang,
    summarizePrestasiByBidang,
    summarizePrestasiLevels,
} from '../competitionHelpers.ts';

describe('competitionHelpers', () => {
    it('extracts relevant domain keywords and ignores stopwords', () => {
        const keywords = getBidangKeywords('Bidang Keahlian UI/UX Design', 'UIX');
        assert.ok(keywords.includes('figma'));
        assert.ok(keywords.includes('ui/ux'));
        assert.equal(keywords.includes('bidang'), false);
        assert.equal(keywords.includes('keahlian'), false);
    });

    it('matches competitions using word boundaries without false substrings', () => {
        const uiCompetition = {
            title: 'Lomba Desain Figma UI/UX Nasional',
            description: 'Kompetisi merancang prototype produk digital',
            tags: ['Nasional'],
        };
        const genericCompetition = {
            title: 'Lomba Gratis Juara Umum Akademik',
            description: 'Pendaftaran terbuka untuk semua siswa berprestasi',
            tags: ['Nasional'],
        };

        assert.equal(matchesCompetitionBidang(uiCompetition, 'UI/UX Design', 'UIX'), true);
        // Kata 'ui' / 'ai' tidak boleh cocok secara keliru di dalam 'pendaftaran' atau 'juara'
        assert.equal(matchesCompetitionBidang(genericCompetition, 'UI/UX Design', 'UIX'), false);
        assert.equal(matchesCompetitionBidang(genericCompetition, 'AI Engineering', 'AI'), false);
    });

    it('prioritizes matching bidang competitions first while preserving relative order', () => {
        const items = [
            { id: '1', title: 'Lomba Fotografi Pelajar', description: 'Seni visual', tags: [] },
            { id: '2', title: 'Hackathon Web & Laravel', description: 'Pengembangan aplikasi', tags: [] },
            { id: '3', title: 'Turnamen E-Sport', description: 'Game kompetitif', tags: [] },
            { id: '4', title: 'Lomba Frontend React Nasional', description: 'UI modern', tags: [] },
        ];

        const prioritized = prioritizeCompetitionsByBidang(items, 'Web Programming', 'RPL');
        assert.deepEqual(
            prioritized.map((c) => ({ id: c.id, rel: c.isRelevantBidang })),
            [
                { id: '2', rel: true },
                { id: '4', rel: true },
                { id: '1', rel: false },
                { id: '3', rel: false },
            ]
        );
    });

    it('normalizes and summarizes prestasi levels in descending prestige order', () => {
        assert.equal(normalizeTingkatKey('Kota / Kabupaten'), 'kabupaten_kota');
        assert.equal(normalizeTingkatKey('Tingkat Internasional'), 'internasional');

        const summary = summarizePrestasiLevels([
            { tingkat_lomba: 'sekolah' },
            { tingkat_lomba: 'nasional' },
            { tingkat_lomba: 'nasional' },
            { tingkat_lomba: 'internasional' },
        ]);

        assert.deepEqual(summary, [
            { key: 'internasional', label: 'Internasional', count: 1 },
            { key: 'nasional', label: 'Nasional', count: 2 },
            { key: 'sekolah', label: 'Sekolah', count: 1 },
        ]);
    });

    it('summarizes prestasi by bidang when resolved and ignores blank entries', () => {
        const bidangMap = new Map<string, string>([
            ['1', 'Web Programming'],
            ['2', 'Cyber Security'],
        ]);

        const summary = summarizePrestasiByBidang(
            [
                { siswa_bidang_id: '2', siswa_bidang_name: '' },
                { siswa_bidang_id: '1', siswa_bidang_name: '' },
                { siswa_bidang_id: '1', siswa_bidang_name: '' },
                { siswa_bidang_id: null, siswa_bidang_name: '' },
            ],
            (id, raw) => raw || (id ? bidangMap.get(id) || '' : '')
        );

        assert.deepEqual(summary, [
            { key: '1', label: 'Web Programming', count: 2 },
            { key: '2', label: 'Cyber Security', count: 1 },
        ]);
    });

    it('identifies image certificate URLs cleanly despite query params', () => {
        assert.equal(isImageCertificateUrl('https://example.com/storage/sertif.PNG?v=123'), true);
        assert.equal(isImageCertificateUrl('/storage/sertifikat_prestasi/abc.webp'), true);
        assert.equal(isImageCertificateUrl('https://example.com/sertifikat.pdf'), false);
        assert.equal(isImageCertificateUrl('https://drive.google.com/file/d/123/view'), false);
        assert.equal(isImageCertificateUrl(null), false);
    });
});
