/**
 * Utilitas deduplikasi request paralel (in-flight) & memory cache ber-TTL singkat untuk GET API.
 * Menggunakan generation counter agar respons GET lama yang datang setelah mutasi tidak menimpa cache baru.
 */
export interface RequestCacheOptions {
    defaultTtlMs?: number;
    maxEntries?: number;
}

interface CacheEntry {
    value: unknown;
    expiresAt: number;
}

export class RequestCache {
    private readonly defaultTtlMs: number;
    private readonly maxEntries: number;
    private readonly cache = new Map<string, CacheEntry>();
    private readonly inflight = new Map<string, Promise<unknown>>();
    private generation = 0;

    constructor(options: RequestCacheOptions = {}) {
        this.defaultTtlMs = options.defaultTtlMs ?? 25_000;
        this.maxEntries = options.maxEntries ?? 120;
    }

    async run<T>(params: {
        key: string;
        ttlMs?: number;
        now?: () => number;
        loader: () => Promise<T>;
    }): Promise<T> {
        const { key, ttlMs = this.defaultTtlMs, now = () => Date.now(), loader } = params;
        const currentTime = now();

        if (ttlMs > 0) {
            const cached = this.cache.get(key);
            if (cached && currentTime < cached.expiresAt) {
                return cached.value as T;
            }
            if (cached) {
                this.cache.delete(key);
            }
        }

        const existingInflight = this.inflight.get(key);
        if (existingInflight) {
            return existingInflight as Promise<T>;
        }

        const startGen = this.generation;
        const promise = loader()
            .then((result) => {
                if (ttlMs > 0 && this.generation === startGen) {
                    if (this.cache.size >= this.maxEntries) {
                        const oldestKey = this.cache.keys().next().value;
                        if (oldestKey !== undefined) {
                            this.cache.delete(oldestKey);
                        }
                    }
                    this.cache.set(key, {
                        value: result,
                        expiresAt: now() + ttlMs,
                    });
                }
                return result;
            })
            .finally(() => {
                if (this.inflight.get(key) === promise) {
                    this.inflight.delete(key);
                }
            });

        this.inflight.set(key, promise);
        return promise;
    }

    invalidate(): void {
        this.generation += 1;
        this.cache.clear();
        this.inflight.clear();
    }

    size(): number {
        return this.cache.size;
    }
}

export const apiRequestCache = new RequestCache({
    defaultTtlMs: 25_000,
    maxEntries: 120,
});
