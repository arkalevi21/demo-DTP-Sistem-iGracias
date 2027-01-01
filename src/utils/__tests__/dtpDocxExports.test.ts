import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { JournalEntry, Student } from '@/types';
import {
    buildJurnalDocxWorkbookSheets,
    buildNilaiDocxWorkbookSheets,
    groupBidangExportSections,
} from '../dtpDocxExports.ts';
import { buildJurnalDocxBuffer, buildNilaiDocxBuffer } from '../dtpWordExport.ts';
import { buildMultiSheetExcelBuffer, parseSpreadsheetWorkbook } from '../excelExport.ts';

const sampleStudents: Student[] = [
    {
        id: 'stu-1',
        id_user: 'stu-1',
        name: 'Ahmad Yasin',
        nama_lengkap: 'Ahmad Yasin',
        class: 'XI TJAT 4',
        avatar: '',
        identifier: '501251020',
        nomor_induk: '501251020',
        kategori_mapping: 'middle',
        journal: { green: 1, yellow: 0, red: 0 },
        projectCount: 0,
        assessment_summary: {
            internal: { count: 1, average_score: 1, category: 'slow' },
            industry: { count: 1, average_score: 3, category: 'fast' },
            combined: {
                score: 2,
                category: 'middle',
                weight_internal: 50,
                weight_industry: 50,
                mode: 'combined_50_50',
            },
        },
    },
];

const sampleJournals: JournalEntry[] = [
    {
        id: 'sesi-rabu-1',
        mentorId: 'guru-1',
        mentorName: 'Ilham Okta',
        mentorRole: 'pengajar_internal',
        date: '2026-12-09',
        waktu_mulai: '2026-12-09T13:00:00+07:00',
        subject: 'Network System Administrator',
        sessionType: 'regular',
        topic: 'Dasar Linux Server',
        notes: 'Setup SSH dan firewall dasar',
        status_sesi: 'selesai',
        presensi: [
            {
                id_presensi: 'p1',
                siswa_id: 'stu-1',
                status_kehadiran: 'hadir',
                is_terlambat: false,
            },
        ],
        evaluations: [
            {
                studentId: 'stu-1',
                siswa_id: 'stu-1',
                studentName: 'Ahmad Yasin',
                flag: 'red',
                capaian_kompetensi: 'pendampingan',
                status_portofolio: 'belum',
                note: 'Belum submit tugas',
                attendance: 'H',
            },
        ],
    },
    {
        id: 'sesi-kamis-1',
        mentorId: 'mentor-1',
        mentorName: 'Darian Rizaludin',
        mentorRole: 'pengajar_industri',
        date: '2026-12-10',
        waktu_mulai: '2026-12-10T13:00:00+07:00',
        subject: 'Network System Administrator',
        sessionType: 'review',
        topic: 'Routing BGP Industri',
        notes: 'Praktik BGP peering',
        status_sesi: 'selesai',
        presensi: [
            {
                id_presensi: 'p2',
                siswa_id: 'stu-1',
                status_kehadiran: 'izin',
                is_terlambat: false,
            },
        ],
        evaluations: [
            {
                studentId: 'stu-1',
                siswa_id: 'stu-1',
                studentName: 'Ahmad Yasin',
                flag: 'green',
                capaian_kompetensi: 'tercapai',
                status_portofolio: 'selesai',
                note: '',
                attendance: 'H',
            },
        ],
    },
];

describe('dtpDocxExports', () => {
    it('builds Jurnal.docx style multi-sheet workbook with Daftar Hadir and Jurnal DTP', async () => {
        const sheets = buildJurnalDocxWorkbookSheets({
            bidangName: 'Network System Administrator',
            students: sampleStudents,
            journals: sampleJournals,
        });

        assert.equal(sheets.length, 2);
        assert.equal(sheets[0].name, 'Daftar Hadir');
        assert.equal(sheets[1].name, 'Jurnal DTP');

        const hadirStudentRow = sheets[0].rows[5];
        assert.equal(hadirStudentRow[1], '501251020');
        assert.equal(hadirStudentRow[2], 'Ahmad Yasin');
        assert.equal(hadirStudentRow[4], 'H');
        assert.equal(hadirStudentRow[9], 'I');

        const jurnalRow1 = sheets[1].rows[4];
        assert.equal(jurnalRow1[0], 1);
        assert.ok(String(jurnalRow1[2]).includes('Ilham Okta'));
        assert.ok(String(jurnalRow1[2]).includes('Darian Rizaludin'));
        assert.ok(String(jurnalRow1[3]).includes('Dasar Linux Server'));
        assert.ok(String(jurnalRow1[4]).includes('Routing BGP Industri'));

        const buffer = await buildMultiSheetExcelBuffer(sheets);
        const parsed = await parseSpreadsheetWorkbook(buffer);
        assert.deepEqual(parsed.map((s) => s.name), ['Daftar Hadir', 'Jurnal DTP']);
    });

    it('builds NILAI.docx style workbook separating Internal, External, and 50:50 result', async () => {
        const sheets = buildNilaiDocxWorkbookSheets({
            bidangName: 'Network System Administrator',
            students: sampleStudents,
            journals: sampleJournals,
        });

        assert.equal(sheets.length, 1);
        assert.equal(sheets[0].name, 'Daftar Nilai');

        const studentRow = sheets[0].rows[5];
        assert.equal(studentRow[1], 'Ahmad Yasin');
        assert.ok(String(studentRow[3]).includes('Pendampingan'));
        assert.ok(String(studentRow[8]).includes('Tercapai'));
        assert.equal(studentRow[13], 'Perlu Pendampingan');
        assert.equal(studentRow[14], 'Melampaui Target');
        assert.equal(studentRow[15], 'Sesuai Target');

        const buffer = await buildMultiSheetExcelBuffer(sheets);
        const parsed = await parseSpreadsheetWorkbook(buffer);
        assert.deepEqual(parsed.map((s) => s.name), ['Daftar Nilai']);
    });

    it('builds complete multi-bidang Word (.docx) files matching Jurnal.docx and NILAI.docx', async () => {
        const sections = groupBidangExportSections({
            subjects: [
                { id: 'bid-nsa', name: 'Network System Administrator' },
                { id: 'bid-cld', name: 'Cloud Engineer' },
            ],
            students: sampleStudents,
            journals: sampleJournals,
        });

        assert.equal(sections.length, 1);

        const kopBytes = fs.readFileSync(path.resolve(process.cwd(), 'public/kop-surat-dtp.jpg'));
        const jurnalDocx = await buildJurnalDocxBuffer({
            sections,
            periodeLabel: 'November 2026',
            kopSuratBytes: new Uint8Array(kopBytes),
        });
        assert.equal(jurnalDocx[0], 0x50); // 'P' (PK zip header)
        assert.equal(jurnalDocx[1], 0x4b); // 'K'
        assert.ok(jurnalDocx.byteLength > 2000);

        const nilaiDocx = await buildNilaiDocxBuffer({
            sections: [
                ...sections,
                {
                    bidangName: 'Cloud Engineer',
                    students: [],
                    journals: [],
                },
            ],
            periodeLabel: 'November 2026',
        });
        assert.equal(nilaiDocx[0], 0x50);
        assert.equal(nilaiDocx[1], 0x4b);
        assert.ok(nilaiDocx.byteLength > 2000);
    });
});
