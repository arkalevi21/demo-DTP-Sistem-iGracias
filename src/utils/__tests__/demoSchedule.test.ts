import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    resolveDemoScheduleContext,
    resolveMostRecentWeekdayIso,
    setDemoModeFlag,
    setDemoSimulatedDay,
} from '../demoSchedule.ts';

function setupStorage() {
    const store = new Map<string, string>();
    const g = globalThis as unknown as {
        window?: Record<string, unknown>;
        localStorage?: Storage;
    };
    const mockStorage = {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
            store.set(k, v);
        },
        removeItem: (k: string) => {
            store.delete(k);
        },
        clear: () => store.clear(),
        key: () => null,
        length: 0,
    } as unknown as Storage;

    g.localStorage = mockStorage;
    g.window = {
        location: { search: '' },
        dispatchEvent: () => true,
    };
}

describe('demoSchedule helpers', () => {
    it('resolves most recent Wednesday and Thursday dates cleanly on Friday', () => {
        const friday = new Date(2026, 11, 18); // Fri Dec 18 2026
        assert.equal(resolveMostRecentWeekdayIso(3, friday), '2026-12-16');
        assert.equal(resolveMostRecentWeekdayIso(4, friday), '2026-12-17');
    });

    it('enforces real schedule when backend demo mode is disabled', () => {
        setupStorage();
        setDemoModeFlag(false);
        setDemoSimulatedDay('kamis');
        const friday = new Date(2026, 11, 18);
        const ctx = resolveDemoScheduleContext(friday);
        assert.equal(ctx.isDemoMode, false);
        assert.equal(ctx.simulatedDay, 'auto');
        assert.equal(ctx.effectiveDayOfWeek, 5);
        assert.equal(ctx.effectiveDateIso, '2026-12-18');
    });

    it('switches cleanly between simulated Wednesday and Thursday when demo mode is active', () => {
        setupStorage();
        setDemoModeFlag(true);
        const friday = new Date(2026, 11, 18);

        setDemoSimulatedDay('rabu');
        const wedCtx = resolveDemoScheduleContext(friday);
        assert.equal(wedCtx.isDemoMode, true);
        assert.equal(wedCtx.simulatedDay, 'rabu');
        assert.equal(wedCtx.effectiveDayOfWeek, 3);
        assert.equal(wedCtx.effectiveDateIso, '2026-12-16');

        setDemoSimulatedDay('kamis');
        const thuCtx = resolveDemoScheduleContext(friday);
        assert.equal(thuCtx.effectiveDayOfWeek, 4);
        assert.equal(thuCtx.effectiveDateIso, '2026-12-17');
    });
});
