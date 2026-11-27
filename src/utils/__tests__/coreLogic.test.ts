import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { analyzeStudent } from '../studentLogic.ts';
import { toBackendRole, toFrontendRole } from '../../types/api.ts';
import { asRecord, extractArray, extractRecord, str, optStr } from '../apiHelpers.ts';
import {
    getCurrentSemesterLabel,
    generateMonthOptions,
    getThursdayDatesInMonth,
    generateAcademicMonths,
    getDefaultCurrentMonthIndex,
} from '../dateHelpers.ts';
import type { Student } from '../../types/index.ts';

function makeStudent(overrides: Partial<Student> = {}): Student {
    return {
        id: 'stu-1',
        name: 'Siswa Uji',
        class: 'XI SIJA 1',
        avatar: '',
        subject: 'Cyber Security',
        attendance: 90,
        journal: { green: 4, yellow: 1, red: 0 },
        avgScore: 88,
        projectCount: 2,
        ...overrides,
    };
}

describe('analyzeStudent', () => {
    it('honors explicit kategori_mapping values from backend', () => {
        assert.deepEqual(analyzeStudent(makeStudent({ kategori_mapping: 'fast' })), {
            category: 'Fast',
            reason: 'Fast Learner (Ready to Hire)',
            isReadyToHire: true,
            readinessScore: 100,
        });

        assert.deepEqual(analyzeStudent(makeStudent({ kategori_mapping: 'middle' })), {
            category: 'Middle',
            reason: 'Middle Learner (Progres Belajar Sesuai Kurikulum)',
            isReadyToHire: false,
            readinessScore: 70,
        });

        assert.deepEqual(analyzeStudent(makeStudent({ kategori_mapping: 'slow' })), {
            category: 'Slow',
            reason: 'Slow Learner (Memerlukan Pendampingan Belajar)',
            isReadyToHire: false,
            readinessScore: 40,
        });

        assert.deepEqual(analyzeStudent(makeStudent({ kategori_mapping: 'belum_dipetakan' })), {
            category: 'belum_dipetakan',
            reason: 'Belum dilakukan pemetaan talenta',
            isReadyToHire: false,
            readinessScore: 0,
        });
    });

    it('returns belum_dipetakan when both journal and attendance are missing', () => {
        const res = analyzeStudent(
            makeStudent({
                kategori_mapping: undefined,
                attendance: null,
                journal: { green: 0, yellow: 0, red: 0 },
            })
        );
        assert.equal(res.category, 'belum_dipetakan');
        assert.equal(res.readinessScore, 0);
        assert.equal(res.isReadyToHire, false);
    });

    it('classifies Slow Learner when attendance is below 70%', () => {
        const res = analyzeStudent(
            makeStudent({
                kategori_mapping: undefined,
                attendance: 65,
                journal: { green: 10, yellow: 0, red: 0 },
            })
        );
        assert.equal(res.category, 'Slow');
        assert.equal(res.isReadyToHire, false);
        assert.match(res.reason, /70%/);
    });

    it('classifies Slow Learner when red journal ratio exceeds 30%', () => {
        const res = analyzeStudent(
            makeStudent({
                kategori_mapping: undefined,
                attendance: 95,
                journal: { green: 2, yellow: 2, red: 2 }, // 33.3% red
            })
        );
        assert.equal(res.category, 'Slow');
        assert.equal(res.isReadyToHire, false);
        assert.match(res.reason, /Merah/);
    });

    it('classifies Fast Learner (Ready to Hire) when green >= 75%, avgScore >= 85, and attendance >= 85', () => {
        const res = analyzeStudent(
            makeStudent({
                kategori_mapping: undefined,
                attendance: 90,
                avgScore: 86,
                journal: { green: 4, yellow: 1, red: 0 }, // 80% green
                projectCount: 1,
            })
        );
        assert.equal(res.category, 'Fast');
        assert.equal(res.isReadyToHire, true);
        assert.ok(res.readinessScore >= 85);
    });

    it('defaults to Middle Learner when between thresholds and caps project bonus at 20 points', () => {
        const res = analyzeStudent(
            makeStudent({
                kategori_mapping: undefined,
                attendance: 80,
                avgScore: 80,
                journal: { green: 3, yellow: 3, red: 0 }, // 50% green
                projectCount: 10, // capped at 5 -> 20 pts
            })
        );
        // 80*0.3 (24) + 50*0.3 (15) + 80*0.2 (16) + 20 = 75
        assert.equal(res.category, 'Middle');
        assert.equal(res.isReadyToHire, false);
        assert.equal(res.readinessScore, 75);
    });
});

describe('API role mappers', () => {
    it('maps frontend and backend role aliases to canonical backend roles', () => {
        assert.equal(toBackendRole('admin'), 'admin');
        assert.equal(toBackendRole('internal_mentor'), 'pengajar_internal');
        assert.equal(toBackendRole('pengajar_internal'), 'pengajar_internal');
        assert.equal(toBackendRole('industry_mentor'), 'pengajar_industri');
        assert.equal(toBackendRole('pengajar_industri'), 'pengajar_industri');
        assert.equal(toBackendRole('student'), 'siswa');
        assert.equal(toBackendRole('siswa'), 'siswa');
        assert.equal(toBackendRole('unknown_role'), 'admin');
    });

    it('maps backend and frontend role aliases to canonical frontend roles', () => {
        assert.equal(toFrontendRole('admin'), 'admin');
        assert.equal(toFrontendRole('pengajar_internal'), 'internal_mentor');
        assert.equal(toFrontendRole('internal_mentor'), 'internal_mentor');
        assert.equal(toFrontendRole('pengajar_industri'), 'industry_mentor');
        assert.equal(toFrontendRole('industry_mentor'), 'industry_mentor');
        assert.equal(toFrontendRole('siswa'), 'student');
        assert.equal(toFrontendRole('student'), 'student');
        assert.equal(toFrontendRole('other'), 'admin');
    });
});

describe('apiHelpers', () => {
    it('asRecord rejects primitives and arrays', () => {
        assert.deepEqual(asRecord(null), {});
        assert.deepEqual(asRecord(['a']), {});
        assert.deepEqual(asRecord('str'), {});
        assert.deepEqual(asRecord({ id: 1 }), { id: 1 });
    });

    it('extractArray handles direct arrays, data arrays, and nested custom keys', () => {
        assert.deepEqual(extractArray([{ id: 1 }]), [{ id: 1 }]);
        assert.deepEqual(extractArray({ data: [{ name: 'A' }] }), [{ name: 'A' }]);
        assert.deepEqual(
            extractArray({ data: { items: [{ code: 'X' }] } }, 'items'),
            [{ code: 'X' }]
        );
        assert.deepEqual(extractArray({ users: [{ id: 9 }] }, 'users'), [{ id: 9 }]);
        assert.deepEqual(extractArray(null, 'users'), []);
    });

    it('extractRecord resolves data envelopes and keyed objects', () => {
        assert.deepEqual(extractRecord({ data: { user: { id: 5 } } }, 'user'), { id: 5 });
        assert.deepEqual(extractRecord({ item: { name: 'Item 1' } }, 'item'), { name: 'Item 1' });
        assert.deepEqual(extractRecord({ id: 2, ok: true }), { id: 2, ok: true });
        assert.equal(extractRecord(null), null);
    });

    it('str and optStr safely coerce strings, numbers, and booleans', () => {
        assert.equal(str('hello'), 'hello');
        assert.equal(str(42), '42');
        assert.equal(str(false), 'false');
        assert.equal(str(null, 'fallback'), 'fallback');

        assert.equal(optStr('ok'), 'ok');
        assert.equal(optStr(0), '0');
        assert.equal(optStr(''), undefined);
        assert.equal(optStr(false), undefined);
    });
});

describe('dateHelpers', () => {
    it('computes Indonesian academic semester labels accurately', () => {
        assert.equal(
            getCurrentSemesterLabel(new Date(2026, 10, 15)), // November 2026
            'Semester Ganjil 2026/2027'
        );
        assert.equal(
            getCurrentSemesterLabel(new Date(2026, 2, 10)), // March 2026
            'Semester Genap 2025/2026'
        );
    });

    it('generates expected month window and marks the reference month as current', () => {
        const ref = new Date(2026, 10, 27); // November 2026
        const options = generateMonthOptions(2, 1, ref);
        assert.equal(options.length, 4);
        assert.deepEqual(
            options.map((m) => m.code),
            ['2026-09', '2026-10', '2026-11', '2026-12']
        );
        assert.equal(options[2].label, 'November 2026');
        assert.equal(options[2].isCurrent, true);
        assert.equal(options[1].isCurrent, false);
        assert.equal(getDefaultCurrentMonthIndex(options, ref), 2);
    });

    it('extracts up to 4 Thursday session slots in a month', () => {
        const slots = getThursdayDatesInMonth(2026, 10); // November 2026 (has 4 Thursdays: 5, 12, 19, 26)
        assert.equal(slots.length, 4);
        assert.deepEqual(
            slots.map((s) => s.fullDate),
            ['2026-11-05', '2026-11-12', '2026-11-19', '2026-11-26']
        );
        assert.equal(slots[0].shortDate, '5 Nov');
        assert.equal(slots[3].sessionNumber, 4);

        const academic = generateAcademicMonths(0, 0, new Date(2026, 10, 1));
        assert.equal(academic.length, 1);
        assert.equal(academic[0].sessions.length, 4);
    });
});
