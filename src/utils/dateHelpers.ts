const MONTH_NAMES_ID = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const SHORT_MONTHS_ID = [
    'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
    'Jul', 'Ags', 'Sep', 'Okt', 'Nov', 'Des',
];

export interface DynamicMonthOption {
    code: string;
    label: string;
    name: string;
    year: number;
    isCurrent?: boolean;
}

export interface DynamicSessionSlot {
    id: string;
    sessionNumber: number;
    title: string;
    weekLabel: string;
    shortDate: string;
    fullDate: string;
}

export interface DynamicAcademicMonth extends DynamicMonthOption {
    sessions: DynamicSessionSlot[];
}

export function getAcademicYearLabel(date: Date = new Date()): string {
    const month = date.getMonth() + 1;
    const year = date.getFullYear();
    return month >= 7 ? `${year}/${year + 1}` : `${year - 1}/${year}`;
}

export function getCurrentSemesterLabel(date: Date = new Date()): string {
    const month = date.getMonth() + 1;
    const academicYear = getAcademicYearLabel(date);
    return month >= 7 ? `Semester Ganjil ${academicYear}` : `Semester Genap ${academicYear}`;
}

export function formatIndoNotificationDate(rawDate?: string | null): {
    dateGroup: string;
    timeLabel: string;
    timestampMs: number;
} {
    const now = new Date();
    const todayIso = now.toLocaleDateString('sv-SE');
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const yesterdayIso = yesterday.toLocaleDateString('sv-SE');

    if (!rawDate) {
        const fallbackStr = now.toLocaleDateString('id-ID', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
        });
        return { dateGroup: 'Hari Ini', timeLabel: fallbackStr, timestampMs: now.getTime() };
    }

    const strVal = String(rawDate).trim();
    const dateOnlyMatch = strVal.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    let dt: Date;
    let hasClockTime = false;

    if (dateOnlyMatch) {
        dt = new Date(Number(dateOnlyMatch[1]), Number(dateOnlyMatch[2]) - 1, Number(dateOnlyMatch[3]), 12, 0, 0);
    } else {
        dt = new Date(strVal);
        hasClockTime = /T\d{2}:\d{2}|\s\d{2}:\d{2}/.test(strVal);
    }

    if (Number.isNaN(dt.getTime())) {
        return { dateGroup: 'Terbaru', timeLabel: strVal, timestampMs: 0 };
    }

    const isoDate = dt.toLocaleDateString('sv-SE');
    const dateLabel = dt.toLocaleDateString('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    });

    let timeLabel = dateLabel;
    if (hasClockTime) {
        const hh = String(dt.getHours()).padStart(2, '0');
        const mm = String(dt.getMinutes()).padStart(2, '0');
        timeLabel = `${dateLabel} · ${hh}:${mm}`;
    }

    let dateGroup = 'Sebelumnya';
    if (isoDate === todayIso) dateGroup = 'Hari Ini';
    else if (isoDate === yesterdayIso) dateGroup = 'Kemarin';
    else if (isoDate > todayIso) dateGroup = 'Mendatang';

    return { dateGroup, timeLabel, timestampMs: dt.getTime() };
}

function parseYearMonthFromRawDate(rawDate?: string): { year: number; month: number } | null {
    if (!rawDate) return null;
    const trimmed = rawDate.trim();
    const isoMatch = /^(\d{4})-(\d{1,2})/.exec(trimmed);
    if (isoMatch) {
        const year = Number(isoMatch[1]);
        const month = Number(isoMatch[2]);
        if (year >= 2000 && month >= 1 && month <= 12) {
            return { year, month };
        }
    }
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) return null;
    return { year: parsed.getFullYear(), month: parsed.getMonth() + 1 };
}

export function getAcademicYearFromDate(rawDate?: string): string | null {
    const ym = parseYearMonthFromRawDate(rawDate);
    if (!ym) return null;
    return ym.month >= 7 ? `${ym.year}/${ym.year + 1}` : `${ym.year - 1}/${ym.year}`;
}

export function getSemesterFromDate(rawDate?: string): 'ganjil' | 'genap' | null {
    const ym = parseYearMonthFromRawDate(rawDate);
    if (!ym) return null;
    return ym.month >= 7 ? 'ganjil' : 'genap';
}

export function matchesAcademicPeriodDate(
    rawDate: string | undefined,
    academicYear: string = 'all',
    semester: 'all' | 'ganjil' | 'genap' = 'all'
): boolean {
    if ((academicYear === 'all' || !academicYear) && semester === 'all') return true;
    if (!rawDate) return true;

    const ym = parseYearMonthFromRawDate(rawDate);
    if (!ym) return true;

    if (academicYear && academicYear !== 'all') {
        const itemAcademicYear = ym.month >= 7 ? `${ym.year}/${ym.year + 1}` : `${ym.year - 1}/${ym.year}`;
        if (itemAcademicYear !== academicYear) return false;
    }

    if (semester !== 'all') {
        const itemSemester = ym.month >= 7 ? 'ganjil' : 'genap';
        if (itemSemester !== semester) return false;
    }

    return true;
}

export function getAcademicYearOptions(
    rawDates: Array<string | undefined> = [],
    referenceDate: Date = new Date()
): string[] {
    const currentYearStart = Number(getAcademicYearLabel(referenceDate).split('/')[0]);
    const set = new Set<string>([
        `${currentYearStart - 1}/${currentYearStart}`,
        `${currentYearStart}/${currentYearStart + 1}`,
    ]);

    rawDates.forEach((raw) => {
        const ay = getAcademicYearFromDate(raw);
        if (ay) set.add(ay);
    });

    return Array.from(set).sort((a, b) => b.localeCompare(a));
}

export function generateMonthOptions(
    monthsBack = 14,
    monthsAhead = 2,
    referenceDate: Date = new Date()
): DynamicMonthOption[] {
    const nowYear = referenceDate.getFullYear();
    const nowMonth = referenceDate.getMonth();
    const currentKey = `${nowYear}-${String(nowMonth + 1).padStart(2, '0')}`;

    const list: DynamicMonthOption[] = [];
    for (let offset = -monthsBack; offset <= monthsAhead; offset++) {
        const d = new Date(nowYear, nowMonth + offset, 1);
        const year = d.getFullYear();
        const mIdx = d.getMonth();
        const code = `${year}-${String(mIdx + 1).padStart(2, '0')}`;
        const name = MONTH_NAMES_ID[mIdx];
        list.push({
            code,
            name,
            year,
            label: `${name} ${year}`,
            isCurrent: code === currentKey,
        });
    }
    return list;
}

export function getThursdayDatesInMonth(year: number, monthIndexZeroBased: number): DynamicSessionSlot[] {
    const thursdays: Date[] = [];
    const d = new Date(year, monthIndexZeroBased, 1);
    while (d.getMonth() === monthIndexZeroBased) {
        if (d.getDay() === 4) {
            thursdays.push(new Date(d));
        }
        d.setDate(d.getDate() + 1);
    }

    return thursdays.slice(0, 4).map((dt, idx) => {
        const yyyy = dt.getFullYear();
        const mm = String(dt.getMonth() + 1).padStart(2, '0');
        const dd = String(dt.getDate()).padStart(2, '0');
        const shortM = SHORT_MONTHS_ID[dt.getMonth()];
        return {
            id: `${yyyy}-${mm}-${idx + 1}`,
            sessionNumber: idx + 1,
            title: `Sesi ${idx + 1}`,
            weekLabel: `Pekan ${idx + 1}`,
            shortDate: `${dt.getDate()} ${shortM}`,
            fullDate: `${yyyy}-${mm}-${dd}`,
        };
    });
}

export function generateAcademicMonths(
    monthsBack = 14,
    monthsAhead = 2,
    referenceDate: Date = new Date()
): DynamicAcademicMonth[] {
    return generateMonthOptions(monthsBack, monthsAhead, referenceDate).map((opt) => {
        const [y, m] = opt.code.split('-').map(Number);
        return {
            ...opt,
            sessions: getThursdayDatesInMonth(y, m - 1),
        };
    });
}

export function getDefaultCurrentMonthIndex<T extends { code?: string; key?: string }>(
    months: T[],
    referenceDate: Date = new Date()
): number {
    const currentKey = `${referenceDate.getFullYear()}-${String(referenceDate.getMonth() + 1).padStart(2, '0')}`;
    const idx = months.findIndex((m) => (m.code || m.key) === currentKey);
    if (idx !== -1) return idx;
    return Math.max(0, months.length - 1);
}

export interface KaldikSemesterRange {
    academicYear: string;
    semester: 'ganjil' | 'genap';
    label: string;
    startDate: string;
    endDate: string;
}

export const KALDIK_SMK_JATIM_SEMESTERS: readonly KaldikSemesterRange[] = [
    {
        academicYear: '2025/2026',
        semester: 'ganjil',
        label: 'Semester Ganjil 2025/2026',
        startDate: '2025-07-14',
        endDate: '2025-12-19',
    },
    {
        academicYear: '2025/2026',
        semester: 'genap',
        label: 'Semester Genap 2025/2026',
        startDate: '2026-01-05',
        endDate: '2026-06-19',
    },
    {
        academicYear: '2026/2027',
        semester: 'ganjil',
        label: 'Semester Ganjil 2026/2027',
        startDate: '2026-07-13',
        endDate: '2026-12-18',
    },
    {
        academicYear: '2026/2027',
        semester: 'genap',
        label: 'Semester Genap 2026/2027',
        startDate: '2027-01-04',
        endDate: '2027-06-18',
    },
] as const;

export function getKaldikSemesterRange(
    academicYear: string,
    semester: 'ganjil' | 'genap'
): KaldikSemesterRange {
    const found = KALDIK_SMK_JATIM_SEMESTERS.find(
        (item) => item.academicYear === academicYear && item.semester === semester
    );
    if (found) return found;

    const startYear = Number(academicYear.split('/')[0]) || new Date().getFullYear();
    return semester === 'ganjil'
        ? {
              academicYear,
              semester,
              label: `Semester Ganjil ${academicYear}`,
              startDate: `${startYear}-07-13`,
              endDate: `${startYear}-12-19`,
          }
        : {
              academicYear,
              semester,
              label: `Semester Genap ${academicYear}`,
              startDate: `${startYear + 1}-01-04`,
              endDate: `${startYear + 1}-06-19`,
          };
}

export function formatYearMonthLabel(code: string): string {
    const match = /^(\d{4})-(\d{2})$/.exec(code.trim());
    if (!match) return code;
    const year = Number(match[1]);
    const monthIndex = Number(match[2]) - 1;
    const name = MONTH_NAMES_ID[monthIndex];
    return name ? `${name} ${year}` : code;
}

export function extractMonthOptionsFromDates(rawDates: Array<string | undefined>): DynamicMonthOption[] {
    const seen = new Set<string>();
    for (const raw of rawDates) {
        const ym = parseYearMonthFromRawDate(raw);
        if (!ym) continue;
        const code = `${ym.year}-${String(ym.month).padStart(2, '0')}`;
        seen.add(code);
    }

    return Array.from(seen)
        .sort((a, b) => b.localeCompare(a))
        .map((code) => {
            const [y, m] = code.split('-').map(Number);
            const name = MONTH_NAMES_ID[m - 1] || code;
            return {
                code,
                label: `${name} ${y}`,
                name,
                year: y,
            };
        });
}

export function matchesYearMonth(rawDate: string | undefined, yearMonth: string): boolean {
    if (!yearMonth || yearMonth === 'all') return true;
    const ym = parseYearMonthFromRawDate(rawDate);
    if (!ym) return false;
    return `${ym.year}-${String(ym.month).padStart(2, '0')}` === yearMonth;
}

export function formatRelativeUploadTime(
    dateString?: string,
    referenceDate: Date = new Date()
): string {
    if (!dateString) return '';
    const date = new Date(dateString);
    if (Number.isNaN(date.getTime())) return '';

    const diffSec = Math.max(0, Math.floor((referenceDate.getTime() - date.getTime()) / 1000));
    if (diffSec < 60) return 'Baru saja';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)} menit lalu`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} jam lalu`;
    if (diffSec < 604800) return `${Math.floor(diffSec / 86400)} hari lalu`;

    const sameYear = date.getFullYear() === referenceDate.getFullYear();
    const day = date.getDate();
    if (sameYear) {
        return `${day} ${MONTH_NAMES_ID[date.getMonth()] || ''}`.trim();
    }
    return `${day} ${SHORT_MONTHS_ID[date.getMonth()] || ''} ${date.getFullYear()}`.trim();
}
