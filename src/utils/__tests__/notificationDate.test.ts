import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatIndoNotificationDate } from '../dateHelpers.ts';

describe('formatIndoNotificationDate', () => {
    it('formats ISO date in Indonesian weekday, day month year order', () => {
        const res = formatIndoNotificationDate('2026-12-25');
        assert.match(res.timeLabel, /Jumat,\s*25\s*Desember\s*2026/);
    });

    it('includes local clock time when ISO datetime includes time', () => {
        const res = formatIndoNotificationDate('2026-12-25T14:30:00');
        assert.match(res.timeLabel, /Jumat,\s*25\s*Desember\s*2026\s*·\s*14:30/);
    });
});
