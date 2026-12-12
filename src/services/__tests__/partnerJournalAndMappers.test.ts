import test from 'node:test';
import assert from 'node:assert/strict';
import type { JournalEntry } from '../../types/index.ts';

const { findLatestPartnerJournal } = await import('../../components/dashboard/mentor/mentorDashboardHelpers.ts');

function makeJournal(overrides: Partial<JournalEntry>): JournalEntry {
    return {
        id: '1',
        subject: 'Fullstack Web',
        subjectId: '1',
        date: '2026-12-09',
        topic: 'Topik DTP',
        notes: 'Ringkasan',
        ringkasan_jurnal: 'Ringkasan',
        rekomendasi_berikutnya: '',
        sessionType: 'regular',
        mentorId: '2',
        mentorName: 'Partner DTP',
        evaluations: [],
        ...overrides,
    };
}

test('findLatestPartnerJournal skips active/empty sessions and prioritizes finished partner notes', () => {
    const journals: JournalEntry[] = [
        // Sesi baru check-in Kamis yang masih aktif dan belum diisi
        makeJournal({
            id: '10',
            date: '2026-12-10',
            mentorId: '99',
            mentorRole: 'pengajar_industri',
            status_sesi: 'aktif',
            notes: '',
            ringkasan_jurnal: '',
            rekomendasi_berikutnya: '',
        }),
        // Sesi Kamis sebelumnya yang sudah selesai & ada rekomendasi
        makeJournal({
            id: '9',
            date: '2026-12-03',
            mentorId: '99',
            mentorRole: 'pengajar_industri',
            status_sesi: 'selesai',
            notes: 'Praktik REST API',
            ringkasan_jurnal: 'Praktik REST API',
            rekomendasi_berikutnya: 'Lanjut integrasi auth',
        }),
    ];

    const result = findLatestPartnerJournal({
        journals,
        isIndustryMentor: false,
        mentorBidangId: '1',
        currentUserId: '5',
    });

    assert.ok(result);
    assert.equal(result.id, '9');
    assert.equal(result.rekomendasi_berikutnya, 'Lanjut integrasi auth');
});

test('findLatestPartnerJournal matches explicit partner role on replacement day and ignores same-role colleague', () => {
    const journals: JournalEntry[] = [
        // Sesama guru internal di hari Kamis (tidak boleh dianggap partner)
        makeJournal({
            id: '20',
            date: '2026-12-10',
            mentorId: '7',
            mentorRole: 'pengajar_internal',
            status_sesi: 'selesai',
            notes: 'Kelas pengganti sesama internal',
        }),
        // Mentor industri mengajar kelas pengganti di hari Jumat (explicit role match)
        makeJournal({
            id: '19',
            date: '2026-12-11',
            mentorId: '99',
            mentorRole: 'pengajar_industri',
            status_sesi: 'selesai',
            notes: 'Code review industri',
        }),
    ];

    const result = findLatestPartnerJournal({
        journals,
        isIndustryMentor: false,
        mentorBidangId: '1',
        currentUserId: '5',
    });

    assert.ok(result);
    assert.equal(result.id, '19');

    // Jika hanya ada sesama internal, return null
    const internalOnly = findLatestPartnerJournal({
        journals: [journals[0]],
        isIndustryMentor: false,
        mentorBidangId: '1',
        currentUserId: '5',
    });
    assert.equal(internalOnly, null);
});
