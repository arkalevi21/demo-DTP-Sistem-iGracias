'use client';

import { useMemo, useSyncExternalStore } from 'react';
import {
    DEMO_DAY_CHANGE_EVENT,
    DemoSimulatedDay,
    getDemoSimulatedDay,
    isDemoModeFlag,
    resolveDemoScheduleContext,
} from '@/utils/demoSchedule';

function subscribeDemoSchedule(callback: () => void): () => void {
    if (typeof window === 'undefined') return () => {};
    window.addEventListener(DEMO_DAY_CHANGE_EVENT, callback);
    window.addEventListener('storage', callback);
    return () => {
        window.removeEventListener(DEMO_DAY_CHANGE_EVENT, callback);
        window.removeEventListener('storage', callback);
    };
}

function getDemoSnapshotKey(): string {
    return `${isDemoModeFlag() ? '1' : '0'}:${getDemoSimulatedDay()}`;
}

function getServerDemoSnapshotKey(): string {
    return '0:auto';
}

export function useDemoSchedule() {
    const snapshotKey = useSyncExternalStore(
        subscribeDemoSchedule,
        getDemoSnapshotKey,
        getServerDemoSnapshotKey
    );

    const isServerDefault = snapshotKey === '0:auto';

    return useMemo(() => {
        void snapshotKey;
        const base = new Date();
        if (typeof window === 'undefined' || isServerDefault) {
            return {
                isDemoMode: false,
                simulatedDay: 'auto' as DemoSimulatedDay,
                effectiveDayOfWeek: base.getDay(),
                effectiveDateIso: base.toLocaleDateString('sv-SE'),
                effectiveDate: new Date(base.getFullYear(), base.getMonth(), base.getDate()),
                formattedDateLong: base.toLocaleDateString('id-ID', {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                }),
                formattedDateCompact: base.toLocaleDateString('id-ID', {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short',
                }),
            };
        }
        return resolveDemoScheduleContext(base);
    }, [snapshotKey, isServerDefault]);
}
