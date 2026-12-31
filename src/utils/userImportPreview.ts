import type { SpreadsheetSheetData } from '@/utils/excelExport';

export type PreviewRoleCode = 'siswa' | 'pengajar_internal' | 'pengajar_industri' | 'admin';
export type RequestedImportRole = 'auto' | 'student' | 'internal_mentor' | 'industry_mentor';

export interface PreviewUserRow {
    rowNumber: number;
    nama: string;
    username: string;
    nomorInduk: string;
    email: string;
    role: PreviewRoleCode;
    bidang: string;
    kelas: string;
    angkatan: string;
    isDuplicate: boolean;
    duplicateReason?: string;
    hasWarning: boolean;
}

export interface SpreadsheetAnalysis {
    headerRowIndex: number;
    headers: string[];
    detectedRole: PreviewRoleCode;
    roleCounts: Partial<Record<PreviewRoleCode, number>>;
    totalValidRows: number;
    newRowCount: number;
    duplicateRowCount: number;
    previewRows: PreviewUserRow[];
    allRows: PreviewUserRow[];
    hasExplicitUsernameColumn: boolean;
    hasBidangColumn: boolean;
}

export interface ExistingImportUserRef {
    username?: string;
    nomor_induk?: string;
    identifier?: string;
    email?: string;
    nama_lengkap?: string;
    name?: string;
    role?: string;
    class?: string;
    kelas?: string;
    subject?: string;
}

const NAME_KEYS = [
    'nama_lengkap', 'nama', 'name',
    'nama_siswa', 'nama_lengkap_siswa',
    'nama_guru', 'nama_mentor', 'nama_pengajar', 'peserta',
];

const INDUK_KEYS = [
    'nomor_induk', 'no_induk', 'nis_nip', 'nip_nis', 'nis', 'nisn', 'nip', 'nuptk', 'identifier',
];

const BIDANG_KEYS = [
    'bidang_dtp', 'bidang', 'bidang_kompetensi', 'kompetensi', 'peminatan', 'subject', 'materi',
];

const KELAS_KEYS = ['kelas', 'rombel', 'class'];

const ROLE_KEYS = ['role', 'peran', 'jabatan', 'kategori', 'jenis'];

const MENTOR_FINANCE_KEYS = [
    'no_rekening', 'nomor_rekening', 'rekening',
    'nama_bank', 'bank',
    'harga', 'tarif_per_sesi', 'tarif', 'honor',
    'no_ktp', 'mitra', 'nama_mitra', 'industri', 'perusahaan',
];

const TEACHER_ONLY_KEYS = ['nip', 'nuptk', 'kode_guru', 'nama_guru', 'guru'];
const STUDENT_ONLY_KEYS = ['kelas', 'rombel', 'class', 'nis', 'nisn', 'angkatan', 'nama_siswa', 'nama_lengkap_siswa'];

const RECOGNIZED_HEADER_KEYS = new Set([
    ...NAME_KEYS,
    ...INDUK_KEYS,
    'username',
    ...BIDANG_KEYS,
    ...MENTOR_FINANCE_KEYS,
    ...KELAS_KEYS,
    'angkatan',
    ...ROLE_KEYS,
    'email',
]);

const ROLE_MAP: Record<string, PreviewRoleCode> = {
    student: 'siswa',
    siswa: 'siswa',
    murid: 'siswa',
    peserta: 'siswa',
    'peserta didik': 'siswa',
    pelajar: 'siswa',
    internal_mentor: 'pengajar_internal',
    pengajar_internal: 'pengajar_internal',
    guru_internal: 'pengajar_internal',
    'guru internal': 'pengajar_internal',
    'guru produktif': 'pengajar_internal',
    guru: 'pengajar_internal',
    'pendamping rabu': 'pengajar_internal',
    'pengajar sekolah': 'pengajar_internal',
    'pembimbing internal': 'pengajar_internal',
    internal: 'pengajar_internal',
    industry_mentor: 'pengajar_industri',
    pengajar_industri: 'pengajar_industri',
    mentor_industri: 'pengajar_industri',
    'mentor industri': 'pengajar_industri',
    mentor: 'pengajar_industri',
    praktisi: 'pengajar_industri',
    'praktisi industri': 'pengajar_industri',
    industri: 'pengajar_industri',
    mitra: 'pengajar_industri',
    pemateri: 'pengajar_industri',
    admin: 'admin',
    administrator: 'admin',
};

const REQUESTED_ROLE_MAP: Record<string, PreviewRoleCode> = {
    student: 'siswa',
    internal_mentor: 'pengajar_internal',
    industry_mentor: 'pengajar_industri',
    siswa: 'siswa',
    pengajar_internal: 'pengajar_internal',
    pengajar_industri: 'pengajar_industri',
};

const SHORT_NAME_PREFIXES = new Set(['m', 'moh', 'moch', 'muh']);
const ACADEMIC_TITLE_REGEX = /\b(?:s\.?\s*kom|s\.?\s*tr\.?\s*(?:t|kom)|s\.?\s*pd|s\.?\s*s\.?\s*t|s\.?\s*t|s\.?\s*si|s\.?\s*e|m\.?\s*kom|m\.?\s*pd|m\.?\s*t|m\.?\s*sc|m\.?\s*ba|a\.?\s*md|ph\.?\s*d|dr|prof|ir)\.?\b/gi;

export function normalizeColumnKey(col: string): string {
    return col
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
}

export function extractNameTokens(rawName: string): string[] {
    const withoutCommaTitles = rawName.replace(/,.*$/, '');
    const withoutTitles = withoutCommaTitles.replace(ACADEMIC_TITLE_REGEX, ' ');
    const withoutHonorifics = withoutTitles.trim().replace(/^(?:dr|prof|ir|h|hj|ust|ustadz)\.?\s+/i, '');

    return withoutHonorifics
        .trim()
        .split(/\s+/)
        .map((part) =>
            part
                .normalize('NFKD')
                .replace(/[\u0300-\u036f]/g, '')
                .toLowerCase()
                .replace(/[^a-z0-9]/g, '')
        )
        .filter(Boolean);
}

function sanitizeExplicitUsername(raw: string): string {
    if (!raw.trim()) return '';
    return raw
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9._-]+/g, '_')
        .replace(/^[._-]+|[._-]+$/g, '');
}

function detectHeaderRowIndex(rows: string[][]): number {
    const scanLimit = Math.min(rows.length, 10);
    let fallbackNameRow: number | null = null;

    for (let i = 0; i < scanLimit; i++) {
        const cols = rows[i].map(normalizeColumnKey);
        const matches = cols.filter((c) => RECOGNIZED_HEADER_KEYS.has(c)).length;
        const hasName = cols.some((c) => NAME_KEYS.includes(c));
        if (hasName && matches >= 2) {
            return i;
        }
        if (hasName && fallbackNameRow === null) {
            fallbackNameRow = i;
        }
    }

    return fallbackNameRow ?? 0;
}

function firstNonEmpty(assoc: Record<string, string>, keys: string[]): string {
    for (const k of keys) {
        const v = assoc[k]?.trim();
        if (v) return v;
    }
    return '';
}

export function parseCsvText(rawText: string): string[][] {
    const cleanText = (rawText.startsWith('\uFEFF') ? rawText.slice(1) : rawText).replace(/\r\n|\r/g, '\n');
    if (!cleanText.trim()) return [];

    const parseWithDelimiter = (text: string, delimiter: string): string[][] => {
        const rows: string[][] = [];
        let currentRow: string[] = [];
        let currentCell = '';
        let inQuotes = false;

        for (let i = 0; i < text.length; i++) {
            const ch = text[i];
            if (ch === '"') {
                if (inQuotes && text[i + 1] === '"') {
                    currentCell += '"';
                    i++;
                } else {
                    inQuotes = !inQuotes;
                }
            } else if (ch === delimiter && !inQuotes) {
                currentRow.push(currentCell.trim());
                currentCell = '';
            } else if (ch === '\n' && !inQuotes) {
                currentRow.push(currentCell.trim());
                if (currentRow.some((c) => c.length > 0)) {
                    rows.push(currentRow);
                }
                currentRow = [];
                currentCell = '';
            } else {
                currentCell += ch;
            }
        }
        currentRow.push(currentCell.trim());
        if (currentRow.some((c) => c.length > 0)) {
            rows.push(currentRow);
        }
        return rows;
    };

    const candidates = [',', ';', '\t'];
    let bestDelimiter = ',';
    let bestScore = 0;
    const sampleText = cleanText.split('\n').slice(0, 12).join('\n');

    for (const candidate of candidates) {
        const sampleRows = parseWithDelimiter(sampleText, candidate);
        if (sampleRows.length === 0) continue;
        const counts = sampleRows.map((r) => r.length);
        const maxCols = Math.max(...counts);
        if (maxCols <= 1) continue;
        const consistent = counts.filter((c) => c === maxCols).length;
        const score = maxCols * 10 + consistent;
        if (score > bestScore) {
            bestScore = score;
            bestDelimiter = candidate;
        }
    }

    return parseWithDelimiter(cleanText, bestDelimiter);
}

function cleanCell(raw: unknown): string {
    const trimmed = String(raw ?? '').trim();
    if (!trimmed) return '';
    const lower = trimmed.toLowerCase();
    if (['-', "'-", '—', '–', 'n/a', 'na', 'null', 'none', 'undefined'].includes(lower)) {
        return '';
    }
    if (trimmed.startsWith("'-")) {
        return '';
    }
    return trimmed;
}

function nameScopeKey(nama: string, role: string, kelas = '', bidang = ''): string {
    const tokens = extractNameTokens(nama);
    const cleanNama = tokens.length > 0 ? tokens.join(' ') : nama.trim().toLowerCase();
    return `${cleanNama}|${role.trim().toLowerCase()}|${kelas.trim().toLowerCase()}|${bidang.trim().toLowerCase()}`;
}

function normalizeBidangCompare(raw: string): string {
    return raw.trim().toLowerCase().replace(/\s+/g, ' ');
}

function pickRepresentativePreviewRows(allRows: PreviewUserRow[]): PreviewUserRow[] {
    const byRole = new Map<PreviewRoleCode, PreviewUserRow[]>();
    for (const row of allRows) {
        const list = byRole.get(row.role) || [];
        list.push(row);
        byRole.set(row.role, list);
    }
    if (byRole.size <= 1) {
        const newRows = allRows.filter((r) => !r.isDuplicate);
        const dupRows = allRows.filter((r) => r.isDuplicate);
        if (newRows.length > 0 && dupRows.length > 0) {
            return [...newRows.slice(0, 3), ...dupRows.slice(0, 2)];
        }
        return allRows.slice(0, 5);
    }
    const order: PreviewRoleCode[] = ['siswa', 'pengajar_internal', 'pengajar_industri', 'admin'];
    const picked: PreviewUserRow[] = [];
    for (const role of order) {
        const list = byRole.get(role);
        if (!list) continue;
        const fresh = list.find((r) => !r.isDuplicate);
        const dup = list.find((r) => r.isDuplicate);
        if (fresh) picked.push(fresh);
        if (dup && picked.length < 6) picked.push(dup);
        if (!dup && list.length > 1 && picked.length < 6) picked.push(list[1]);
    }
    return picked.slice(0, 6);
}

export function pickBestSheetIndex(sheets: SpreadsheetSheetData[]): number {
    if (sheets.length <= 1) return 0;

    let bestIdx = 0;
    let bestScore = -1;

    sheets.forEach((sheet, idx) => {
        const headerIdx = detectHeaderRowIndex(sheet.rows);
        const headerCols = (sheet.rows[headerIdx] || []).map(normalizeColumnKey);
        const hasName = headerCols.some((c) => NAME_KEYS.includes(c));
        const recognized = headerCols.filter((c) => RECOGNIZED_HEADER_KEYS.has(c)).length;
        const dataCount = Math.max(0, sheet.rows.length - headerIdx - 1);
        const score = (hasName ? 1000 : 0) + recognized * 25 + dataCount;
        if (score > bestScore) {
            bestScore = score;
            bestIdx = idx;
        }
    });

    return bestIdx;
}

export function analyzeSpreadsheetRows(
    rows: string[][],
    requestedRole: RequestedImportRole = 'auto',
    existingUsers: ExistingImportUserRef[] = []
): SpreadsheetAnalysis {
    if (rows.length === 0) {
        return {
            headerRowIndex: 0,
            headers: [],
            detectedRole: REQUESTED_ROLE_MAP[requestedRole] ?? 'siswa',
            roleCounts: {},
            totalValidRows: 0,
            newRowCount: 0,
            duplicateRowCount: 0,
            previewRows: [],
            allRows: [],
            hasExplicitUsernameColumn: false,
            hasBidangColumn: false,
        };
    }

    const headerRowIndex = detectHeaderRowIndex(rows);
    const headers = rows[headerRowIndex] || [];
    const normalizedHeader = headers.map(normalizeColumnKey);
    const dataRows = rows.slice(headerRowIndex + 1);

    const parsed: Array<{ rowNumber: number; assoc: Record<string, string>; nama: string }> = [];
    for (let i = 0; i < dataRows.length; i++) {
        const rawRow = dataRows[i];
        const assoc: Record<string, string> = {};
        normalizedHeader.forEach((key, idx) => {
            if (!key) return;
            assoc[key] = cleanCell(rawRow[idx]);
        });
        const nama = firstNonEmpty(assoc, NAME_KEYS);
        if (!nama || nama.toLowerCase() === 'total' || /^\d+$/.test(nama)) {
            continue;
        }
        parsed.push({
            rowNumber: headerRowIndex + i + 2,
            assoc,
            nama,
        });
    }

    let detectedRole: PreviewRoleCode = 'siswa';
    if (requestedRole !== 'auto' && REQUESTED_ROLE_MAP[requestedRole]) {
        detectedRole = REQUESTED_ROLE_MAP[requestedRole];
    } else {
        const votes: Partial<Record<PreviewRoleCode, number>> = {};
        for (const item of parsed) {
            const rawRole = firstNonEmpty(item.assoc, ROLE_KEYS).toLowerCase().replace(/\s+/g, ' ');
            const mapped = ROLE_MAP[rawRole] ?? ROLE_MAP[rawRole.replace(/\s+/g, '_')];
            if (mapped && mapped !== 'admin') {
                votes[mapped] = (votes[mapped] || 0) + 1;
            }
        }
        const sortedVotes = Object.entries(votes).sort((a, b) => b[1] - a[1]);
        if (sortedVotes.length > 0) {
            detectedRole = sortedVotes[0][0] as PreviewRoleCode;
        } else if (normalizedHeader.some((c) => MENTOR_FINANCE_KEYS.includes(c))) {
            detectedRole = 'pengajar_industri';
        } else {
            const hasStudentSignals = normalizedHeader.some((c) => STUDENT_ONLY_KEYS.includes(c));
            const hasTeacherSignals = normalizedHeader.some((c) => TEACHER_ONLY_KEYS.includes(c));
            if (hasTeacherSignals && !hasStudentSignals) {
                detectedRole = 'pengajar_internal';
            } else if (!hasStudentSignals && parsed.length > 0) {
                const titledCount = parsed.filter((item) => {
                    ACADEMIC_TITLE_REGEX.lastIndex = 0;
                    return ACADEMIC_TITLE_REGEX.test(item.nama);
                }).length;
                if (titledCount / parsed.length >= 0.4) {
                    detectedRole = 'pengajar_internal';
                }
            }
        }
    }

    const usedUsernames = new Set<string>();
    const existingFirstNames = new Set<string>();
    const existingNomorInduks = new Set<string>();
    const existingEmails = new Set<string>();
    const existingNameScopeKeys = new Set<string>();

    for (const u of existingUsers) {
        const uname = (u.username || '').toLowerCase().trim();
        if (uname) {
            usedUsernames.add(uname);
            const firstPart = uname.split('_')[0];
            if (firstPart) existingFirstNames.add(firstPart);
        }
        const induk = cleanCell(u.nomor_induk ?? u.identifier).toLowerCase();
        if (induk && induk !== uname) {
            existingNomorInduks.add(induk);
        } else if (u.nomor_induk && cleanCell(u.nomor_induk)) {
            existingNomorInduks.add(cleanCell(u.nomor_induk).toLowerCase());
        }
        const email = cleanCell(u.email).toLowerCase();
        if (email) {
            existingEmails.add(email);
        }
        const fullName = u.nama_lengkap || u.name || '';
        const tokens = extractNameTokens(fullName);
        if (tokens.length > 0) {
            existingFirstNames.add(tokens[0]);
        }
        const rawExistingRole = (u.role || 'student').toLowerCase().trim();
        const mappedExistingRole = ROLE_MAP[rawExistingRole] || REQUESTED_ROLE_MAP[rawExistingRole] || rawExistingRole;
        const existingKelas = cleanCell(u.kelas ?? u.class);
        const existingBidang = cleanCell(u.subject);
        if (fullName) {
            existingNameScopeKeys.add(
                nameScopeKey(fullName, mappedExistingRole, existingKelas, normalizeBidangCompare(existingBidang))
            );
        }
    }

    const batchFirstNameCounts = new Map<string, number>();
    for (const item of parsed) {
        const tokens = extractNameTokens(item.nama);
        if (tokens.length > 0) {
            const first = tokens[0];
            batchFirstNameCounts.set(first, (batchFirstNameCounts.get(first) || 0) + 1);
        }
    }

    const currentYear = String(new Date().getFullYear());
    const allRows: PreviewUserRow[] = parsed.map((item) => {
        const rawRole = firstNonEmpty(item.assoc, ROLE_KEYS).toLowerCase().replace(/\s+/g, ' ');
        const rowRole = ROLE_MAP[rawRole] ?? ROLE_MAP[rawRole.replace(/\s+/g, '_')] ?? detectedRole;
        const explicitUsername = sanitizeExplicitUsername(item.assoc.username || '');
        const nomorInduk = firstNonEmpty(item.assoc, INDUK_KEYS) || (item.assoc.no_ktp || '');
        const email = cleanCell(item.assoc.email);
        const bidang = firstNonEmpty(item.assoc, BIDANG_KEYS);
        const kelas = firstNonEmpty(item.assoc, KELAS_KEYS);
        const angkatan =
            item.assoc.angkatan ||
            (rowRole === 'siswa' && /^(X|XI|XII)\b/i.test(kelas) ? currentYear : '');

        let isDuplicate = false;
        let duplicateReason: string | undefined;

        const indukKey = nomorInduk.toLowerCase().trim();
        const emailKey = email.toLowerCase().trim();
        const scopeKey = nameScopeKey(item.nama, rowRole, kelas, normalizeBidangCompare(bidang));

        if (indukKey && existingNomorInduks.has(indukKey)) {
            isDuplicate = true;
            duplicateReason = 'No. Induk sudah ada';
        } else if (emailKey && existingEmails.has(emailKey)) {
            isDuplicate = true;
            duplicateReason = 'Email sudah ada';
        } else if (explicitUsername && usedUsernames.has(explicitUsername)) {
            isDuplicate = true;
            duplicateReason = 'Username sudah ada';
        } else if (!indukKey && !explicitUsername && existingNameScopeKeys.has(scopeKey)) {
            isDuplicate = true;
            duplicateReason = 'Nama sudah terdaftar';
        }

        let username = explicitUsername;
        if (!username) {
            const tokens = extractNameTokens(item.nama);
            if (tokens.length > 0) {
                const first = tokens[0];
                const hasMultiple = (batchFirstNameCounts.get(first) || 0) > 1;
                const isShortPrefix = SHORT_NAME_PREFIXES.has(first) || first.length <= 2;
                const claimed = existingFirstNames.has(first) || usedUsernames.has(first);

                const candidates: string[] = [];
                if (!hasMultiple && !isShortPrefix && !claimed) {
                    candidates.push(first);
                }
                if (tokens.length >= 2) {
                    for (let len = 2; len <= tokens.length; len++) {
                        candidates.push(tokens.slice(0, len).join('_'));
                    }
                } else {
                    candidates.push(first);
                }

                let picked = candidates.find((c) => !usedUsernames.has(c));
                if (!picked) {
                    const base = candidates[candidates.length - 1] || first;
                    let suffix = 2;
                    while (usedUsernames.has(`${base}_${suffix}`)) {
                        suffix++;
                    }
                    picked = `${base}_${suffix}`;
                }
                username = picked;
                if (!isDuplicate) {
                    usedUsernames.add(username);
                    existingFirstNames.add(first);
                }
            }
        } else if (!isDuplicate) {
            usedUsernames.add(username);
        }

        if (!isDuplicate) {
            if (indukKey) existingNomorInduks.add(indukKey);
            if (emailKey) existingEmails.add(emailKey);
            existingNameScopeKeys.add(scopeKey);
        }

        return {
            rowNumber: item.rowNumber,
            nama: item.nama,
            username,
            nomorInduk,
            email,
            role: rowRole,
            bidang,
            kelas,
            angkatan,
            isDuplicate,
            duplicateReason,
            hasWarning: !username || (!bidang && rowRole !== 'admin'),
        };
    });

    const roleCounts: Partial<Record<PreviewRoleCode, number>> = {};
    let newRowCount = 0;
    let duplicateRowCount = 0;
    for (const row of allRows) {
        roleCounts[row.role] = (roleCounts[row.role] || 0) + 1;
        if (row.isDuplicate) duplicateRowCount++;
        else newRowCount++;
    }

    return {
        headerRowIndex,
        headers,
        detectedRole,
        roleCounts,
        totalValidRows: allRows.length,
        newRowCount,
        duplicateRowCount,
        previewRows: pickRepresentativePreviewRows(allRows),
        allRows,
        hasExplicitUsernameColumn: normalizedHeader.includes('username'),
        hasBidangColumn: normalizedHeader.some((c) => BIDANG_KEYS.includes(c)),
    };
}
