import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
    buildExcelWorkbookBuffer,
    normalizeExcelFilename,
    parseSpreadsheetBuffer,
    sanitizeExcelCell,
} from '../excelExport.ts';
import {
    getAcademicYearFromDate,
    getAcademicYearOptions,
    matchesAcademicPeriodDate,
} from '../dateHelpers.ts';

describe('excelExport', () => {
    it('normalizes filenames to .xlsx and converts .csv suffix safely', () => {
        assert.equal(normalizeExcelFilename('rekap laporan 2026'), 'rekap_laporan_2026.xlsx');
        assert.equal(normalizeExcelFilename('rekap_presensi.csv'), 'rekap_presensi.xlsx');
        assert.equal(normalizeExcelFilename('data_master.XLSX'), 'data_master.XLSX');
    });

    it('sanitizes formula-like strings while preserving numbers', () => {
        assert.equal(sanitizeExcelCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
        assert.equal(sanitizeExcelCell(95), 95);
        assert.equal(sanitizeExcelCell(null), '');
    });

    it('builds valid .xlsx workbook and round-trips rows via parseSpreadsheetBuffer', async () => {
        const buffer = await buildExcelWorkbookBuffer(
            ['Nama Lengkap', 'Username', 'Kelas', 'Bidang'],
            [
                ['Budi Santoso', '2401001', 'XI RPL 1', 'Programmer'],
                ['Siti Rahma', '2401002', 'XI TKJ 2', 'AI Specialist'],
            ],
            'Template:Siswa/DTP'
        );

        assert.ok(buffer.byteLength > 100);
        const parsed = await parseSpreadsheetBuffer(buffer);
        assert.equal(parsed.length, 3);
        assert.deepEqual(parsed[0], ['Nama Lengkap', 'Username', 'Kelas', 'Bidang']);
        assert.deepEqual(parsed[1], ['Budi Santoso', '2401001', 'XI RPL 1', 'Programmer']);
        assert.deepEqual(parsed[2], ['Siti Rahma', '2401002', 'XI TKJ 2', 'AI Specialist']);
    });
});

describe('academicPeriodHelpers', () => {
    it('derives academic year and semester accurately for Indonesian July-June calendar', () => {
        assert.equal(getAcademicYearFromDate('2026-08-15'), '2026/2027');
        assert.equal(getAcademicYearFromDate('2026-03-10'), '2025/2026');
        assert.equal(matchesAcademicPeriodDate('2026-09-01', '2026/2027', 'ganjil'), true);
        assert.equal(matchesAcademicPeriodDate('2026-09-01', '2026/2027', 'genap'), false);
        assert.equal(matchesAcademicPeriodDate('2026-02-12', '2025/2026', 'genap'), true);
        assert.equal(matchesAcademicPeriodDate('2026-02-12', '2026/2027', 'all'), false);
    });

    it('builds descending academic year options including active dates', () => {
        const options = getAcademicYearOptions(['2024-10-01', '2027-01-15'], new Date('2026-10-01'));
        assert.deepEqual(options, ['2026/2027', '2025/2026', '2024/2025']);
    });
});
