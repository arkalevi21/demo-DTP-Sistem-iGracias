/**
 * Utilitas tanggal & periode akademik dinamis DTP SMK Telkom Sidoarjo
 */

const MONTH_NAMES_ID = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const SHORT_MONTHS_ID = [
    'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
    'Jul', 'Ags', 'Sep', 'Okt', 'Nov', 'Des',
];

export interface DynamicMonthOption {
    code: string; // YYYY-MM
    label: string; // "November 2026"
    name: string; // "November"
    year: number;
    isCurrent?: boolean;
}

export interface DynamicSessionSlot {
    id: string;
    sessionNumber: number;
    title: string;
    weekLabel: string;
    shortDate: string;
    fullDate: string; // YYYY-MM-DD (hari Kamis tiap pekan sebagai slot default mingguan)
}

export interface DynamicAcademicMonth extends DynamicMonthOption {
    sessions: DynamicSessionSlot[];
}

export function getCurrentSemesterLabel(date: Date = new Date()): string {
    const month = date.getMonth() + 1; // 1-12
    const year = date.getFullYear();
    const isGanjil = month >= 7;
    const academicYear = isGanjil ? `${year}/${year + 1}` : `${year - 1}/${year}`;
    return isGanjil ? `Semester Ganjil ${academicYear}` : `Semester Genap ${academicYear}`;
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
