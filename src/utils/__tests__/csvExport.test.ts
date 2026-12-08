import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
    buildCsvContent,
    normalizeCsvFilename,
    sanitizeCsvCell,
} from '../csvExport.ts';

describe('csvExport', () => {
    it('escapes commas, quotes, and newlines properly and preserves hashtags/percent', () => {
        assert.equal(sanitizeCsvCell('Juara 1 #Hackathon 100%'), 'Juara 1 #Hackathon 100%');
        assert.equal(sanitizeCsvCell('Web, Mobile & "UI/UX"'), '"Web, Mobile & ""UI/UX"""');
        assert.equal(sanitizeCsvCell('Baris 1\nBaris 2'), '"Baris 1\nBaris 2"');
        assert.equal(sanitizeCsvCell(null), '');
        assert.equal(sanitizeCsvCell(undefined), '');
    });

    it('guards against spreadsheet formula injection while allowing plain numbers', () => {
        assert.equal(sanitizeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
        assert.equal(sanitizeCsvCell('+cmd'), "'+cmd");
        assert.equal(sanitizeCsvCell('@admin'), "'@admin");
        assert.equal(sanitizeCsvCell(-42), '-42');
        assert.equal(sanitizeCsvCell(87.5), '87.5');
    });

    it('builds UTF-8 BOM CSV content with CRLF line endings', () => {
        const csv = buildCsvContent(
            ['Nama', 'Skor'],
            [
                ['Budi, S.', 95],
                ['Siti "R"', 88],
            ]
        );
        assert.ok(csv.startsWith('\uFEFFNama,Skor\r\n'));
        assert.ok(csv.includes('"Budi, S.",95\r\n'));
        assert.ok(csv.includes('"Siti ""R""",88'));
    });

    it('normalizes filenames to safe .csv extension', () => {
        assert.equal(normalizeCsvFilename('rekap laporan 2026'), 'rekap_laporan_2026.csv');
        assert.equal(normalizeCsvFilename('rekap_payroll.CSV'), 'rekap_payroll.CSV');
    });
});
