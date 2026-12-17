export type DemoSimulatedDay = 'auto' | 'rabu' | 'kamis';

const DEMO_MODE_KEY = 'dtp_backend_demo_mode';
const DEMO_DAY_KEY = 'dtp_demo_sim_day';
export const DEMO_DAY_CHANGE_EVENT = 'dtp:demo-day-change';
export const OPEN_DEMO_SWITCHER_EVENT = 'dtp:open-demo-switcher';

export function setDemoModeFlag(enabled: boolean): void {
    if (typeof window === 'undefined') return;
    try {
        const nextVal = enabled ? '1' : '0';
        if (localStorage.getItem(DEMO_MODE_KEY) !== nextVal) {
            localStorage.setItem(DEMO_MODE_KEY, nextVal);
            window.dispatchEvent(new Event(DEMO_DAY_CHANGE_EVENT));
        }
    } catch {
    }
}

export function isDemoModeFlag(): boolean {
    if (typeof window === 'undefined') return false;
    try {
        return localStorage.getItem(DEMO_MODE_KEY) === '1';
    } catch {
        return false;
    }
}

export function getDemoSimulatedDay(): DemoSimulatedDay {
    if (typeof window === 'undefined') return 'auto';
    if (!isDemoModeFlag()) return 'auto';
    try {
        const params = new URLSearchParams(window.location.search);
        const q = (params.get('simulasi_hari') || params.get('hari') || '').toLowerCase();
        if (q === 'rabu' || q === 'kamis' || q === 'auto') {
            localStorage.setItem(DEMO_DAY_KEY, q);
            return q;
        }
        const stored = localStorage.getItem(DEMO_DAY_KEY);
        if (stored === 'rabu' || stored === 'kamis' || stored === 'auto') {
            return stored;
        }
    } catch {
    }
    return 'auto';
}

export function setDemoSimulatedDay(day: DemoSimulatedDay): void {
    if (typeof window === 'undefined') return;
    try {
        localStorage.setItem(DEMO_DAY_KEY, day);
        window.dispatchEvent(new Event(DEMO_DAY_CHANGE_EVENT));
    } catch {
    }
}

export function openDemoPresenterSwitcher(): void {
    if (typeof window === 'undefined' || !isDemoModeFlag()) return;
    window.dispatchEvent(new Event(OPEN_DEMO_SWITCHER_EVENT));
}

export function resolveMostRecentWeekdayIso(targetWeekdayJs: number, baseDate: Date = new Date()): string {
    const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
    const diff = (d.getDay() - targetWeekdayJs + 7) % 7;
    d.setDate(d.getDate() - diff);
    return d.toLocaleDateString('sv-SE');
}

export function resolveDemoScheduleContext(baseDate: Date = new Date()): {
    isDemoMode: boolean;
    simulatedDay: DemoSimulatedDay;
    effectiveDayOfWeek: number;
    effectiveDateIso: string;
    effectiveDate: Date;
    formattedDateLong: string;
    formattedDateCompact: string;
} {
    const isDemoMode = isDemoModeFlag();
    const simulatedDay = getDemoSimulatedDay();
    const realDay = baseDate.getDay();
    const realIso = baseDate.toLocaleDateString('sv-SE');

    let effectiveDayOfWeek = realDay;
    let effectiveDateIso = realIso;
    let effectiveDate = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());

    if (isDemoMode && simulatedDay !== 'auto') {
        effectiveDayOfWeek = simulatedDay === 'kamis' ? 4 : 3;
        effectiveDateIso = resolveMostRecentWeekdayIso(effectiveDayOfWeek, baseDate);
        const [y, m, d] = effectiveDateIso.split('-').map(Number);
        effectiveDate = new Date(y, (m || 1) - 1, d || 1);
    }

    return {
        isDemoMode,
        simulatedDay: isDemoMode ? simulatedDay : 'auto',
        effectiveDayOfWeek,
        effectiveDateIso,
        effectiveDate,
        formattedDateLong: effectiveDate.toLocaleDateString('id-ID', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
        }),
        formattedDateCompact: effectiveDate.toLocaleDateString('id-ID', {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
        }),
    };
}
