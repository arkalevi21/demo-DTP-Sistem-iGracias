import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    analyzeSpreadsheetRows,
    extractNameTokens,
    parseCsvText,
    pickBestSheetIndex,
} from '../userImportPreview.ts';

describe('userImportPreview', () => {
    it('strips academic titles and honorifics cleanly when tokenizing names', () => {
        assert.deepEqual(extractNameTokens('Ilham Okta Alpriansyah, S.Tr.T'), ['ilham', 'okta', 'alpriansyah']);
        assert.deepEqual(extractNameTokens('Dr. Putri Ayu, S.Kom., M.T.'), ['putri', 'ayu']);
    });

    it('detects pengajar_internal from teacher headers and builds first-name disambiguated usernames', () => {
        const rows = [
            ['NIP', 'Nama Guru', 'Bidang'],
            ['GURU-01', 'Siti Aminah, S.Kom.', 'Software Developer'],
            ['GURU-02', 'Ahmad Fauzi, S.Pd.', 'Cloud Engineer'],
            ['GURU-03', 'Ahmad Rizky, S.T.', 'IoT Engineer'],
        ];

        const analysis = analyzeSpreadsheetRows(rows, 'auto');
        assert.equal(analysis.detectedRole, 'pengajar_internal');
        assert.equal(analysis.totalValidRows, 3);
        assert.deepEqual(
            analysis.allRows.map((r) => r.username),
            ['siti', 'ahmad_fauzi', 'ahmad_rizky']
        );
    });

    it('avoids colliding with existing users and keeps NIS separate from username', () => {
        const rows = [
            ['NOMOR INDUK', 'KELAS', 'BIDANG DTP', 'NAMA SISWA'],
            ['1989/338.065', 'XI SIJA 1', 'Software Developer', 'Budi Santoso'],
            ['1445/202.065', 'XI TJAT 1', 'Cloud Engineer', 'Zaki Pratama'],
        ];

        const analysis = analyzeSpreadsheetRows(rows, 'auto', [
            { username: 'budi', nama_lengkap: 'Budi Hartono' },
        ]);

        assert.equal(analysis.detectedRole, 'siswa');
        assert.equal(analysis.allRows[0].username, 'budi_santoso');
        assert.equal(analysis.allRows[0].nomorInduk, '1989/338.065');
        assert.equal(analysis.allRows[1].username, 'zaki');
    });

    it('picks the sheet containing valid user columns in multi-sheet workbooks', () => {
        const bestIdx = pickBestSheetIndex([
            { name: 'Cover', rows: [['LAPORAN DTP SMK TELKOM'], ['TAHUN 2026']] },
            {
                name: 'Data Siswa',
                rows: [
                    ['NOMOR INDUK', 'KELAS', 'BIDANG DTP', 'NAMA'],
                    ['2026001', 'XI SIJA 1', 'Software Developer', 'Dewi Lestari'],
                ],
            },
        ]);

        assert.equal(bestIdx, 1);
    });

    it('detects mixed roles (Siswa + Mentor Industri + Admin), reads NIS/NIP, and strips dash placeholders', () => {
        const rows = [
            ['Nama Lengkap', 'Username', 'NIS/NIP', 'Email', 'Role', 'Bidang', 'Kelas', 'Angkatan', 'Mitra', 'Bank', 'No Rekening', 'Status'],
            ['Siswa Satu', 'siswa1', '1511/1145.067', 's1@test.id', 'Siswa', 'Software Developer', 'XI TJAT 5', '2026', "'-", "'-", "'-", 'Aktif'],
            ['Mentor Satu', 'mentor1', '3578200201900001', 'm1@test.id', 'Mentor Industri', 'Internet of Things (IoT) Engineer', "'-", "'-", "'-", 'BCA', '5085198472', 'Aktif'],
            ['Admin Satu', 'admin', 'ADMIN-DTP', 'admin@test.id', 'Admin', "'-", "'-", "'-", "'-", "'-", "'-", 'Aktif'],
        ];

        const analysis = analyzeSpreadsheetRows(rows, 'auto');
        assert.equal(analysis.roleCounts.siswa, 1);
        assert.equal(analysis.roleCounts.pengajar_industri, 1);
        assert.equal(analysis.roleCounts.admin, 1);
        assert.equal(analysis.allRows[0].nomorInduk, '1511/1145.067');
        assert.equal(analysis.allRows[1].role, 'pengajar_industri');
        assert.equal(analysis.allRows[2].bidang, '');
        assert.equal(analysis.previewRows.length, 3);
    });

    it('flags existing users and duplicate emails/names with titles as duplicates before import', () => {
        const rows = [
            ['Nama Lengkap', 'Username', 'NIS/NIP', 'Email', 'Role', 'Bidang'],
            ['Admin Utama', 'admin', 'ADMIN-DTP', 'admin@test.id', 'Admin', "'-"],
            ['Guru Email Sama', '', '', 'guru@test.id', 'Guru Internal', 'Software Developer'],
            ['Putri Ayu Zartika, S.Tr.T.', '', '', '', 'Guru Internal', 'Software Developer'],
            ['Siswa Baru', '', '2026999', 'baru@test.id', 'Siswa', 'Software Developer'],
        ];

        const existing = [
            { username: 'admin', nomor_induk: 'ADMIN-DTP', email: 'admin@test.id', nama_lengkap: 'Admin Utama', role: 'admin' },
            { username: 'guru_lama', email: 'guru@test.id', nama_lengkap: 'Guru Lama', role: 'internal_mentor', subject: 'Software Developer' },
            { username: 'putri', nama_lengkap: 'Putri Ayu Zartika', role: 'internal_mentor', subject: 'Software Developer' },
        ];

        const analysis = analyzeSpreadsheetRows(rows, 'auto', existing);
        assert.equal(analysis.duplicateRowCount, 3);
        assert.equal(analysis.newRowCount, 1);
        assert.equal(analysis.allRows[0].isDuplicate, true);
        assert.equal(analysis.allRows[1].duplicateReason, 'Email sudah ada');
        assert.equal(analysis.allRows[2].duplicateReason, 'Nama sudah terdaftar');
        assert.equal(analysis.allRows[3].isDuplicate, false);
        assert.equal(analysis.allRows[3].username, 'siswa');
    });

    it('parses CSV with BOM, semicolons, and quoted multiline cells intact', () => {
        const csv = '\uFEFFNama;Kelas;Catatan\n"Budi, S.";XI SIJA 1;"Baris 1\nBaris 2"\nSiti;XI SIJA 2;Aman';
        const rows = parseCsvText(csv);
        assert.equal(rows.length, 3);
        assert.deepEqual(rows[0], ['Nama', 'Kelas', 'Catatan']);
        assert.deepEqual(rows[1], ['Budi, S.', 'XI SIJA 1', 'Baris 1\nBaris 2']);
        assert.deepEqual(rows[2], ['Siti', 'XI SIJA 2', 'Aman']);
    });
});
