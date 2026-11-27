/**
 * SSR-safe storage helper
 */

export const safeStorage = {
    getItem<T = unknown>(key: string, fallback: T): T {
        if (typeof window === 'undefined') return fallback;
        try {
            const item = localStorage.getItem(key);
            return item ? (JSON.parse(item) as T) : fallback;
        } catch {
            return fallback;
        }
    },

    setItem<T = unknown>(key: string, value: T): void {
        if (typeof window === 'undefined') return;
        try {
            localStorage.setItem(key, JSON.stringify(value));
        } catch (e) {
            console.error('Failed to save to localStorage', e);
        }
    },

    removeItem(key: string): void {
        if (typeof window === 'undefined') return;
        try {
            localStorage.removeItem(key);
        } catch (e) {
            console.error('Failed to remove from localStorage', e);
        }
    }
};
