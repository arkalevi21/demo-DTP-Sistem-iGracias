import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
    buildAdminBidangMatrix,
    buildAdminNearestAgendas,
    buildAdminTodoList,
    computeJournalMonthSummary,
    findMissingJournalSessions,
} from '../../components/dashboard/admin/adminDashboardHelpers.ts';
import type {
    AppUserDTO,
    Competition,
    JournalEntry,
    Material,
    PayrollItem,
    Student,
    SubjectDTO,
} from '../../types/index.ts';

function makeSubject(overrides: Partial<SubjectDTO> = {}): SubjectDTO {
    return {
        id: '1',
        code: 'FO',
        name: 'Fiber Optic',
        description: 'Jaringan fiber optic',
        studentIds: [],
        ...overrides,
    };
}

function makeUser(overrides: Partial<AppUserDTO> = {}): AppUserDTO {
    return {
        id: 'u1',
        name: 'Pengajar',
        username: 'pengajar',
        identifier: '100',
        avatar: '',
        role: 'internal_mentor',
        status: 'active',
        ...overrides,
    };
}

function makeMaterial(overrides: Partial<Material> = {}): Material {
    return {
        id: 'm1',
        title: 'Materi',
        description: '',
        subject: 'Fiber Optic',
        date: '2026-11-25',
        type: 'Internal',
        dayOfWeek: 'Rabu',
        teacherName: 'Bu Siti',
        teacherRole: 'Internal Teacher',
        contentType: 'pdf',
        contentUrl: '',
        createdAt: '2026-11-01',
        ...overrides,
    };
}

function makeJournal(overrides: Partial<JournalEntry> = {}): JournalEntry {
    return {
        id: 'j1',
        mentorId: 'u1',
        mentorName: 'Bu Siti',
        date: '2026-11-25',
        subject: 'Fiber Optic',
        topic: 'Sesi KBM',
        notes: 'Baik',
        sessionType: 'regular',
        evaluations: [],
        ...overrides,
    };
}

describe('adminDashboardHelpers', () => {
    it('resolves both internal (Rabu) and industry (Kamis) mentors and real metrics per bidang', () => {
        const subjects: SubjectDTO[] = [
            makeSubject({ id: '1', code: 'FO', name: 'Fiber Optic' }),
            makeSubject({ id: '2', code: 'CS', name: 'Cyber Security' }),
        ];
        const users: AppUserDTO[] = [
            makeUser({
                id: 'u1',
                name: 'Bu Siti',
                username: 'siti',
                identifier: '101',
                role: 'internal_mentor',
                bidang_id: '1',
            }),
            makeUser({
                id: 'u2',
                name: 'Pak Budi',
                username: 'budi',
                identifier: '102',
                role: 'industry_mentor',
                bidang_id: '1',
            }),
        ];
        const students: Student[] = [
            {
                id: 's1',
                name: 'Siswa 1',
                class: 'XI DTP 1',
                avatar: '',
                subject: 'Fiber Optic',
                bidang_id: '1',
                attendance: 90,
                journal: { green: 3, yellow: 0, red: 0 },
                avgScore: 90,
                projectCount: 1,
                kategori_mapping: 'fast',
            },
            {
                id: 's2',
                name: 'Siswa 2',
                class: 'XI DTP 1',
                avatar: '',
                subject: 'Fiber Optic',
                bidang_id: '1',
                attendance: 70,
                journal: { green: 1, yellow: 1, red: 1 },
                avgScore: 70,
                projectCount: 0,
                kategori_mapping: 'slow',
            },
        ];
        const materials: Material[] = [
            makeMaterial({ id: 'm1', title: 'Splicing Fiber', bidang_id: '1' }),
        ];
        const journals: JournalEntry[] = [
            makeJournal({ id: 'j1', subjectId: '1', subject: 'Fiber Optic', topic: 'Splicing' }),
        ];

        const matrix = buildAdminBidangMatrix({ subjects, students, users, materials, journals });
        assert.equal(matrix.length, 2);

        const fo = matrix[0];
        assert.equal(fo.internalMentorName, 'Bu Siti');
        assert.equal(fo.industryMentorName, 'Pak Budi');
        assert.equal(fo.studentsCount, 2);
        assert.equal(fo.fastCount, 1);
        assert.equal(fo.slowCount, 1);
        assert.equal(fo.avgAttendance, 80);
        assert.equal(fo.materialsCount, 1);
        assert.equal(fo.journalsCount, 1);
        assert.equal(fo.status, 'ready');

        const cs = matrix[1];
        assert.equal(cs.status, 'needs_mentor');
        assert.equal(cs.avgAttendance, null);
    });

    it('builds actionable admin todos from disputes, pending payroll, low attendance, and missing mentors', () => {
        const matrix = buildAdminBidangMatrix({
            subjects: [makeSubject({ id: '1', code: 'CS', name: 'Cyber Security' })],
            students: [],
            users: [],
            materials: [],
            journals: [],
        });
        const payrolls: PayrollItem[] = [
            {
                id: 'p1',
                mentorId: 'm1',
                mentor: 'Pak Budi',
                role: 'industry_mentor',
                subject: 'Fiber Optic',
                periode_bulan: '2026-11',
                sessions: 4,
                nominal_tarif_dasar: 350000,
                bonus: 0,
                total: 1400000,
                bank: 'BCA',
                rekening: '123456',
                status: 'pending',
                status_sanggahan: 'diajukan',
            },
        ];
        const students: Student[] = [
            {
                id: 's1',
                name: 'Siswa Kritis',
                class: 'XI DTP 1',
                avatar: '',
                subject: 'Cyber Security',
                attendance: 65,
                journal: { green: 1, yellow: 0, red: 2 },
                avgScore: 60,
                projectCount: 0,
                kategori_mapping: 'belum_dipetakan',
            },
        ];

        const todos = buildAdminTodoList({ matrix, payrolls, students });
        const ids = todos.map((t) => t.id);
        assert.ok(ids.includes('payroll-dispute'));
        assert.ok(ids.includes('payroll-pending'));
        assert.ok(ids.includes('low-attendance'));
        assert.ok(ids.includes('bidang-no-mentor'));
        assert.ok(ids.includes('students-unmapped'));
    });

    it('computes nearest agendas and splits monthly journals into Rabu vs Kamis', () => {
        const materials: Material[] = [
            makeMaterial({ id: 'm1', title: 'K3 Fiber Optic', date: '2026-12-02' }),
            makeMaterial({ id: 'm0', title: 'Sesi Lewat', date: '2026-10-01' }),
        ];
        const competitions: Competition[] = [
            {
                id: 'c1',
                title: 'LKS Jatim',
                deadline: '2026-12-10',
                level: 'Provinsi',
                participants: [],
                image: '',
                tags: ['Cyber Security', 'Nasional'],
                status: 'open',
            },
        ];

        const agendas = buildAdminNearestAgendas({
            materials,
            competitions,
            todayIso: '2026-11-29',
        });
        assert.equal(agendas.length, 2);
        assert.equal(agendas[0].id, 'mat-m1');
        assert.equal(agendas[1].id, 'comp-c1');

        const summary = computeJournalMonthSummary({
            monthPrefix: '2026-11',
            journals: [
                makeJournal({ id: 'j-rabu', date: '2026-11-25', topic: 'Teori' }),
                makeJournal({ id: 'j-kamis', mentorName: 'Pak Budi', date: '2026-11-26', topic: 'Praktik' }),
            ],
        });
        assert.equal(summary.totalMonth, 2);
        assert.equal(summary.wednesdayCount, 1);
        assert.equal(summary.thursdayCount, 1);
    });

    it('detects past scheduled material sessions missing a journal for admin monitoring', () => {
        const materials: Material[] = [
            makeMaterial({ id: 'm-missing', title: 'Routing BGP', date: '2026-12-02', subject: 'Fiber Optic' }),
            makeMaterial({ id: 'm-filled', title: 'OTDR', date: '2026-12-03', type: 'Industrial', dayOfWeek: 'Kamis', subject: 'Fiber Optic' }),
            makeMaterial({ id: 'm-future', title: 'Next Session', date: '2026-12-16', subject: 'Fiber Optic' }),
        ];
        const journals: JournalEntry[] = [
            makeJournal({ id: 'j-ok', date: '2026-12-03', subject: 'Fiber Optic' }),
        ];

        const missing = findMissingJournalSessions({
            materials,
            journals,
            todayIso: '2026-12-12',
        });
        assert.equal(missing.length, 1);
        assert.equal(missing[0].dateIso, '2026-12-02');
        assert.equal(missing[0].bidangName, 'Fiber Optic');

        const todos = buildAdminTodoList({
            matrix: [],
            payrolls: [],
            students: [],
            materials,
            journals,
            todayIso: '2026-12-12',
        });
        assert.ok(todos.some((t) => t.id === 'missing-session-journals' && t.count === 1));
    });
});
