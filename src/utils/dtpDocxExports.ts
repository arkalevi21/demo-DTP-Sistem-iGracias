import type { JournalEntry, Student } from '@/types';
import type { MultiSheetExcelSpec } from '@/utils/excelExport';
import { formatMappingCategoryLabel } from '@/utils/assessmentAccumulation';
import { getJournalWeekday } from '@/components/dashboard/mentor/mentorDashboardHelpers';

function isInternalJournal(entry: JournalEntry): boolean {
    const role = (entry.mentorRole || '').trim().toLowerCase();
    if (role === 'pengajar_internal' || role === 'internal_mentor') return true;
    if (role === 'pengajar_industri' || role === 'industry_mentor') return false;
    return getJournalWeekday(entry) === 3;
}

function isIndustryJournal(entry: JournalEntry): boolean {
    const role = (entry.mentorRole || '').trim().toLowerCase();
    if (role === 'pengajar_industri' || role === 'industry_mentor') return true;
    if (role === 'pengajar_internal' || role === 'internal_mentor') return false;
    return getJournalWeekday(entry) === 4;
}

function sortJournalsChronologically(entries: JournalEntry[]): JournalEntry[] {
    return [...entries].sort((a, b) => {
        const da = new Date(a.waktu_mulai || a.date || 0).getTime();
        const db = new Date(b.waktu_mulai || b.date || 0).getTime();
        return da - db;
    });
}

function formatDateShortId(raw?: string): string {
    if (!raw) return '';
    try {
        const d = new Date(raw);
        if (isNaN(d.getTime())) return raw;
        return d.toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric' });
    } catch {
        return raw;
    }
}

function normalizeAttLetter(raw?: string | null): string {
    const val = (raw || '').trim().toLowerCase();
    if (val === 'hadir' || val === 'h') return 'H';
    if (val === 'izin' || val === 'i') return 'I';
    if (val === 'sakit' || val === 's') return 'S';
    if (val === 'alfa' || val === 'alpa' || val === 'a') return 'A';
    return '';
}

function formatEvalStatusCell(entry: JournalEntry, studentId: string): string {
    const evalRec = (entry.evaluations || []).find(
        (ev) => String(ev.studentId || ev.siswa_id || '') === studentId
    );
    const presRec = (entry.presensi || []).find(
        (pr) => String(pr.siswa_id || '') === studentId
    );

    if (evalRec) {
        const att = (evalRec.attendance || normalizeAttLetter(presRec?.status_kehadiran)).toUpperCase();
        if (att === 'S') return 'Sakit';
        if (att === 'I') return 'Izin';
        if (att === 'A') return 'Alfa';

        const comp = (evalRec.capaian_kompetensi || '').toLowerCase();
        const porto = (evalRec.status_portofolio || '').toLowerCase();
        const compLabel =
            comp === 'tercapai' ? 'Tercapai' : comp === 'pendampingan' ? 'Pendampingan' : 'Proses';
        const portoLabel =
            porto === 'selesai' ? 'Selesai' : porto === 'belum' ? 'Belum submit' : 'Proses';
        const note = (evalRec.komentar || evalRec.note || '').trim();
        return note ? `${compLabel} (${portoLabel}) - ${note}` : `${compLabel} (${portoLabel})`;
    }

    if (presRec) {
        const code = normalizeAttLetter(presRec.status_kehadiran);
        if (code === 'S') return 'Sakit';
        if (code === 'I') return 'Izin';
        if (code === 'A') return 'Alfa';
    }

    return '';
}

interface RosterStudent {
    id: string;
    nis: string;
    nama: string;
    kelas: string;
    student?: Student;
}

function collectRoster(students: Student[], journals: JournalEntry[]): RosterStudent[] {
    const map = new Map<string, RosterStudent>();

    for (const st of students) {
        const id = String(st.id_user || st.id || '');
        if (!id) continue;
        map.set(id, {
            id,
            nis: st.nomor_induk || st.identifier || st.username || '-',
            nama: st.nama_lengkap || st.name || 'Siswa DTP',
            kelas: st.class || st.kelas || '-',
            student: st,
        });
    }

    for (const j of journals) {
        for (const p of j.presensi || []) {
            const id = String(p.siswa_id || '');
            if (!id || map.has(id)) continue;
            map.set(id, {
                id,
                nis: p.identifier || '-',
                nama: p.studentName || 'Siswa DTP',
                kelas: p.kelas || '-',
            });
        }
        for (const ev of j.evaluations || []) {
            const id = String(ev.studentId || ev.siswa_id || '');
            if (!id || map.has(id)) continue;
            map.set(id, {
                id,
                nis: ev.identifier || ev.nisn || '-',
                nama: ev.studentName || 'Siswa DTP',
                kelas: ev.kelas || '-',
            });
        }
    }

    return Array.from(map.values()).sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
}

export interface BidangExportSectionInput {
    bidangName: string;
    students?: Student[];
    journals: JournalEntry[];
    internalMentorName?: string;
    industryMentorName?: string;
}

export function groupBidangExportSections(params: {
    subjects?: Array<{ id?: string; name: string }>;
    students?: Student[];
    journals: JournalEntry[];
    fallbackBidangName?: string;
}): BidangExportSectionInput[] {
    const { subjects = [], students = [], journals, fallbackBidangName = 'Bidang DTP' } = params;
    const sectionMap = new Map<string, BidangExportSectionInput>();

    const ensureSection = (name: string) => {
        const key = name.trim().toLowerCase();
        let sec = sectionMap.get(key);
        if (!sec) {
            sec = { bidangName: name.trim(), students: [], journals: [] };
            sectionMap.set(key, sec);
        }
        return sec;
    };

    const resolveSubjectName = (bidangId?: string, rawName?: string): string => {
        if (bidangId) {
            const matched = subjects.find((s) => s.id && String(s.id) === String(bidangId));
            if (matched?.name) return matched.name;
        }
        if (rawName && rawName !== '-' && rawName !== 'Bidang Keahlian') {
            const matched = subjects.find((s) => s.name.toLowerCase() === rawName.toLowerCase());
            return matched?.name || rawName;
        }
        return fallbackBidangName;
    };

    for (const s of subjects) {
        if (s.name) ensureSection(s.name);
    }

    for (const st of students) {
        if (!st.bidang_id && (!st.subject || st.subject === '-')) continue;
        const name = resolveSubjectName(st.bidang_id, st.subject);
        ensureSection(name).students!.push(st);
    }

    for (const j of journals) {
        const name = resolveSubjectName(j.subjectId, j.subject);
        ensureSection(name).journals.push(j);
    }

    return Array.from(sectionMap.values()).filter(
        (sec) => (sec.students && sec.students.length > 0) || sec.journals.length > 0
    );
}

export function prepareBidangJurnalDataset(params: {
    bidangName: string;
    students?: Student[];
    journals: JournalEntry[];
    internalMentorName?: string;
    industryMentorName?: string;
}) {
    const { bidangName, students = [], journals, internalMentorName, industryMentorName } = params;
    const sorted = sortJournalsChronologically(journals);
    const internalSessions = sorted.filter(isInternalJournal);
    const industrySessions = sorted.filter(isIndustryJournal);
    const internalSlots = Math.max(5, internalSessions.length);
    const industrySlots = Math.max(5, industrySessions.length);
    const roster = collectRoster(students, sorted);

    const hadirRows = roster.map((row, idx) => ({
        no: idx + 1,
        nis: row.nis,
        nama: row.nama,
        kelas: row.kelas,
        internalAtt: Array.from({ length: internalSlots }, (_, slotIdx) => {
            const sesi = internalSessions[slotIdx];
            if (!sesi) return '';
            const pres = (sesi.presensi || []).find((p) => String(p.siswa_id || '') === row.id);
            const ev = (sesi.evaluations || []).find((e) => String(e.studentId || e.siswa_id || '') === row.id);
            return normalizeAttLetter(pres?.status_kehadiran || ev?.attendance);
        }),
        industryAtt: Array.from({ length: industrySlots }, (_, slotIdx) => {
            const sesi = industrySessions[slotIdx];
            if (!sesi) return '';
            const pres = (sesi.presensi || []).find((p) => String(p.siswa_id || '') === row.id);
            const ev = (sesi.evaluations || []).find((e) => String(e.studentId || e.siswa_id || '') === row.id);
            return normalizeAttLetter(pres?.status_kehadiran || ev?.attendance);
        }),
    }));

    const pairingCount = Math.max(5, internalSessions.length, industrySessions.length);
    const resolvedInternalName = internalMentorName || internalSessions.find((s) => s.mentorName)?.mentorName || '-';
    const resolvedIndustryName = industryMentorName || industrySessions.find((s) => s.mentorName)?.mentorName || '-';

    const jurnalRows = Array.from({ length: pairingCount }, (_, i) => {
        const sInt = internalSessions[i];
        const sInd = industrySessions[i];
        const tglParts = [
            sInt ? `Rabu: ${formatDateShortId(sInt.waktu_mulai || sInt.date)}` : null,
            sInd ? `Kamis: ${formatDateShortId(sInd.waktu_mulai || sInd.date)}` : null,
        ].filter(Boolean) as string[];
        const mentorText = [
            `Internal : ${sInt?.mentorName || resolvedInternalName}`,
            `Industri : ${sInd?.mentorName || resolvedIndustryName}`,
        ].join('\n');
        const materiInt = sInt
            ? [sInt.topic, sInt.theoryActivities || sInt.ringkasan_jurnal || sInt.notes].filter(Boolean).join(' — ')
            : '';
        const materiInd = sInd
            ? [sInd.topic, sInd.practiceActivities || sInd.ringkasan_jurnal || sInd.notes].filter(Boolean).join(' — ')
            : '';
        return {
            pertemuan: i + 1,
            tanggal: tglParts.join('\n'),
            mentor: mentorText,
            materiInternal: materiInt,
            materiIndustri: materiInd,
            parafInternal: sInt ? (sInt.status_sesi === 'aktif' ? 'Aktif' : 'Terlaksana') : '',
            parafIndustri: sInd ? (sInd.status_sesi === 'aktif' ? 'Aktif' : 'Terlaksana') : '',
        };
    });

    return {
        bidangName,
        internalSessions,
        industrySessions,
        internalSlots,
        industrySlots,
        hadirRows,
        jurnalRows,
    };
}

export function prepareBidangNilaiDataset(params: {
    bidangName: string;
    students?: Student[];
    journals: JournalEntry[];
}) {
    const { bidangName, students = [], journals } = params;
    const sorted = sortJournalsChronologically(journals);
    const internalSessions = sorted.filter(isInternalJournal);
    const industrySessions = sorted.filter(isIndustryJournal);
    const internalSlots = Math.max(5, internalSessions.length);
    const industrySlots = Math.max(5, industrySessions.length);
    const roster = collectRoster(students, sorted);

    const internalHeaders = Array.from({ length: internalSlots }, (_, i) => {
        const s = internalSessions[i];
        return s ? `${i + 1}. ${s.topic || formatDateShortId(s.waktu_mulai || s.date)}` : `${i + 1}`;
    });
    const industryHeaders = Array.from({ length: industrySlots }, (_, i) => {
        const s = industrySessions[i];
        return s ? `${i + 1}. ${s.topic || formatDateShortId(s.waktu_mulai || s.date)}` : `${i + 1}`;
    });

    const rows = roster.map((row, idx) => {
        const sum = row.student?.assessment_summary;
        return {
            no: idx + 1,
            nama: row.nama,
            kelas: row.kelas,
            internalCells: Array.from({ length: internalSlots }, (_, slotIdx) => {
                const sesi = internalSessions[slotIdx];
                return sesi ? formatEvalStatusCell(sesi, row.id) : '';
            }),
            industryCells: Array.from({ length: industrySlots }, (_, slotIdx) => {
                const sesi = industrySessions[slotIdx];
                return sesi ? formatEvalStatusCell(sesi, row.id) : '';
            }),
            internalSummary:
                sum && sum.internal.average_score !== null ? formatMappingCategoryLabel(sum.internal.category) : '-',
            industrySummary:
                sum && sum.industry.average_score !== null ? formatMappingCategoryLabel(sum.industry.category) : '-',
            combinedSummary:
                sum && sum.combined.score !== null
                    ? formatMappingCategoryLabel(sum.combined.category)
                    : formatMappingCategoryLabel(row.student?.kategori_mapping),
        };
    });

    return {
        bidangName,
        internalSlots,
        industrySlots,
        internalHeaders,
        industryHeaders,
        rows,
    };
}

export function buildJurnalDocxWorkbookSheets(params: {
    bidangName: string;
    tahunPelajaran?: string;
    students?: Student[];
    journals: JournalEntry[];
    internalMentorName?: string;
    industryMentorName?: string;
}): MultiSheetExcelSpec[] {
    const {
        bidangName,
        tahunPelajaran = '2026/2027',
        students = [],
        journals,
        internalMentorName,
        industryMentorName,
    } = params;

    const sorted = sortJournalsChronologically(journals);
    const internalSessions = sorted.filter(isInternalJournal);
    const industrySessions = sorted.filter(isIndustryJournal);
    const internalSlots = Math.max(5, internalSessions.length);
    const industrySlots = Math.max(5, industrySessions.length);
    const roster = collectRoster(students, sorted);

    // Sheet 1: Daftar Hadir (sesuai Tabel 1 Jurnal.docx)
    const hadirHeaderTop: unknown[] = [
        'NO',
        'NIS',
        'NAMA',
        'KELAS',
        'ABSEN INTERNAL PERTEMUAN KE -',
        ...Array(Math.max(0, internalSlots - 1)).fill(''),
        'ABSEN EXTERNAL PERTEMUAN KE -',
        ...Array(Math.max(0, industrySlots - 1)).fill(''),
    ];
    const hadirHeaderNums: unknown[] = [
        '',
        '',
        '',
        '',
        ...Array.from({ length: internalSlots }, (_, i) => i + 1),
        ...Array.from({ length: industrySlots }, (_, i) => i + 1),
    ];

    const hadirDataRows: unknown[][] = roster.map((row, idx) => {
        const internalCells = Array.from({ length: internalSlots }, (_, slotIdx) => {
            const sesi = internalSessions[slotIdx];
            if (!sesi) return '';
            const pres = (sesi.presensi || []).find((p) => String(p.siswa_id || '') === row.id);
            const ev = (sesi.evaluations || []).find((e) => String(e.studentId || e.siswa_id || '') === row.id);
            return normalizeAttLetter(pres?.status_kehadiran || ev?.attendance);
        });
        const industryCells = Array.from({ length: industrySlots }, (_, slotIdx) => {
            const sesi = industrySessions[slotIdx];
            if (!sesi) return '';
            const pres = (sesi.presensi || []).find((p) => String(p.siswa_id || '') === row.id);
            const ev = (sesi.evaluations || []).find((e) => String(e.studentId || e.siswa_id || '') === row.id);
            return normalizeAttLetter(pres?.status_kehadiran || ev?.attendance);
        });

        return [idx + 1, row.nis, row.nama, row.kelas, ...internalCells, ...industryCells];
    });

    const hadirRows: unknown[][] = [
        ['DAFTAR HADIR DTP'],
        [bidangName.toUpperCase()],
        [`TAHUN PELAJARAN ${tahunPelajaran}`],
        hadirHeaderTop,
        hadirHeaderNums,
        ...hadirDataRows,
    ];

    const hadirMerges = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: 3 + internalSlots + industrySlots } },
        { s: { r: 1, c: 0 }, e: { r: 1, c: 3 + internalSlots + industrySlots } },
        { s: { r: 2, c: 0 }, e: { r: 2, c: 3 + internalSlots + industrySlots } },
        { s: { r: 3, c: 0 }, e: { r: 4, c: 0 } },
        { s: { r: 3, c: 1 }, e: { r: 4, c: 1 } },
        { s: { r: 3, c: 2 }, e: { r: 4, c: 2 } },
        { s: { r: 3, c: 3 }, e: { r: 4, c: 3 } },
        { s: { r: 3, c: 4 }, e: { r: 3, c: 3 + internalSlots } },
        {
            s: { r: 3, c: 4 + internalSlots },
            e: { r: 3, c: 3 + internalSlots + industrySlots },
        },
    ];

    // Sheet 2: Jurnal DTP (sesuai Tabel 2 Jurnal.docx)
    const pairingCount = Math.max(5, internalSessions.length, industrySessions.length);
    const resolvedInternalName =
        internalMentorName ||
        internalSessions.find((s) => s.mentorName)?.mentorName ||
        '-';
    const resolvedIndustryName =
        industryMentorName ||
        industrySessions.find((s) => s.mentorName)?.mentorName ||
        '-';

    const jurnalTableRows: unknown[][] = Array.from({ length: pairingCount }, (_, i) => {
        const sInt = internalSessions[i];
        const sInd = industrySessions[i];

        const tglParts = [
            sInt ? `Rabu: ${formatDateShortId(sInt.waktu_mulai || sInt.date)}` : null,
            sInd ? `Kamis: ${formatDateShortId(sInd.waktu_mulai || sInd.date)}` : null,
        ].filter(Boolean);

        const mentorCell = [
            `Internal : ${sInt?.mentorName || resolvedInternalName}`,
            `Industri : ${sInd?.mentorName || resolvedIndustryName}`,
        ].join('\n');

        const materiInt = sInt
            ? [sInt.topic, sInt.theoryActivities || sInt.ringkasan_jurnal || sInt.notes]
                  .filter(Boolean)
                  .join(' — ')
            : '';
        const materiInd = sInd
            ? [sInd.topic, sInd.practiceActivities || sInd.ringkasan_jurnal || sInd.notes]
                  .filter(Boolean)
                  .join(' — ')
            : '';

        return [
            i + 1,
            tglParts.join('\n'),
            mentorCell,
            materiInt,
            materiInd,
            sInt ? (sInt.status_sesi === 'aktif' ? 'Aktif' : 'Terlaksana') : '',
            sInd ? (sInd.status_sesi === 'aktif' ? 'Aktif' : 'Terlaksana') : '',
        ];
    });

    const jurnalRows: unknown[][] = [
        ['JURNAL DTP'],
        [bidangName.toUpperCase()],
        [`TAHUN PELAJARAN ${tahunPelajaran}`],
        [
            'PERTEMUAN KE -',
            'TGL/BULAN/TAHUN',
            'NAMA MENTOR INTERNAL & INDUSTRI',
            'MATERI YANG DIBERIKAN GURU INTERNAL',
            'MATERI YANG DIBERIKAN MENTOR INDUSTRI',
            'PARAF INTERNAL',
            'PARAF INDUSTRI',
        ],
        ...jurnalTableRows,
    ];

    return [
        {
            name: 'Daftar Hadir',
            rows: hadirRows,
            merges: hadirMerges,
            colWidths: [
                5,
                16,
                28,
                12,
                ...Array(internalSlots + industrySlots).fill(5),
            ],
        },
        {
            name: 'Jurnal DTP',
            rows: jurnalRows,
            merges: [
                { s: { r: 0, c: 0 }, e: { r: 0, c: 6 } },
                { s: { r: 1, c: 0 }, e: { r: 1, c: 6 } },
                { s: { r: 2, c: 0 }, e: { r: 2, c: 6 } },
            ],
            colWidths: [14, 22, 34, 38, 38, 16, 16],
        },
    ];
}

export function buildNilaiDocxWorkbookSheets(params: {
    bidangName: string;
    tahunPelajaran?: string;
    students: Student[];
    journals: JournalEntry[];
}): MultiSheetExcelSpec[] {
    const { bidangName, tahunPelajaran = '2026/2027', students, journals } = params;

    const sorted = sortJournalsChronologically(journals);
    const internalSessions = sorted.filter(isInternalJournal);
    const industrySessions = sorted.filter(isIndustryJournal);
    const internalSlots = Math.max(5, internalSessions.length);
    const industrySlots = Math.max(5, industrySessions.length);
    const roster = collectRoster(students, sorted);

    const headerTop: unknown[] = [
        'NO',
        'NAMA',
        'KELAS',
        'MENTOR INTERNAL - MATERI YANG DINILAI',
        ...Array(Math.max(0, internalSlots - 1)).fill(''),
        'MENTOR EXTERNAL - MATERI YANG DINILAI',
        ...Array(Math.max(0, industrySlots - 1)).fill(''),
        'REKAP INTERNAL (50%)',
        'REKAP INDUSTRI (50%)',
        'HASIL AKUMULASI (50:50)',
    ];

    const headerSub: unknown[] = [
        '',
        '',
        '',
        ...Array.from({ length: internalSlots }, (_, i) => {
            const s = internalSessions[i];
            return s ? `${i + 1}. ${s.topic || formatDateShortId(s.waktu_mulai || s.date)}` : `Materi ${i + 1}`;
        }),
        ...Array.from({ length: industrySlots }, (_, i) => {
            const s = industrySessions[i];
            return s ? `${i + 1}. ${s.topic || formatDateShortId(s.waktu_mulai || s.date)}` : `Materi ${i + 1}`;
        }),
        'Skor / Kategori',
        'Skor / Kategori',
        'Skor / Status Akhir',
    ];

    const dataRows: unknown[][] = roster.map((row, idx) => {
        const internalCells = Array.from({ length: internalSlots }, (_, slotIdx) => {
            const sesi = internalSessions[slotIdx];
            return sesi ? formatEvalStatusCell(sesi, row.id) : '';
        });
        const industryCells = Array.from({ length: industrySlots }, (_, slotIdx) => {
            const sesi = industrySessions[slotIdx];
            return sesi ? formatEvalStatusCell(sesi, row.id) : '';
        });

        const sum = row.student?.assessment_summary;
        const intSummary =
            sum && sum.internal.average_score !== null
                ? formatMappingCategoryLabel(sum.internal.category)
                : '-';
        const indSummary =
            sum && sum.industry.average_score !== null
                ? formatMappingCategoryLabel(sum.industry.category)
                : '-';
        const combSummary =
            sum && sum.combined.score !== null
                ? formatMappingCategoryLabel(sum.combined.category)
                : formatMappingCategoryLabel(row.student?.kategori_mapping);

        return [
            idx + 1,
            row.nama,
            row.kelas,
            ...internalCells,
            ...industryCells,
            intSummary,
            indSummary,
            combSummary,
        ];
    });

    const totalCols = 3 + internalSlots + industrySlots + 3;
    const rows: unknown[][] = [
        ['DAFTAR NILAI DTP'],
        [bidangName.toUpperCase()],
        [`TAHUN PELAJARAN ${tahunPelajaran}`],
        headerTop,
        headerSub,
        ...dataRows,
    ];

    const merges = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: totalCols - 1 } },
        { s: { r: 1, c: 0 }, e: { r: 1, c: totalCols - 1 } },
        { s: { r: 2, c: 0 }, e: { r: 2, c: totalCols - 1 } },
        { s: { r: 3, c: 0 }, e: { r: 4, c: 0 } },
        { s: { r: 3, c: 1 }, e: { r: 4, c: 1 } },
        { s: { r: 3, c: 2 }, e: { r: 4, c: 2 } },
        { s: { r: 3, c: 3 }, e: { r: 3, c: 2 + internalSlots } },
        { s: { r: 3, c: 3 + internalSlots }, e: { r: 3, c: 2 + internalSlots + industrySlots } },
    ];

    return [
        {
            name: 'Daftar Nilai',
            rows,
            merges,
            colWidths: [
                5,
                28,
                12,
                ...Array(internalSlots + industrySlots).fill(22),
                24,
                24,
                26,
            ],
        },
    ];
}
