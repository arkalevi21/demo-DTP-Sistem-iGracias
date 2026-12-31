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
    private readonly keyVersions = new Map<string, number>();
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
        const startKeyVersion = this.keyVersions.get(key) ?? 0;
        const promise = loader()
            .then((result) => {
                const currentKeyVersion = this.keyVersions.get(key) ?? 0;
                if (
                    ttlMs > 0 &&
                    this.maxEntries > 0 &&
                    this.generation === startGen &&
                    currentKeyVersion === startKeyVersion
                ) {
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

    invalidate(prefixes?: string | string[]): void {
        if (!prefixes) {
            this.generation += 1;
            this.cache.clear();
            this.inflight.clear();
            this.keyVersions.clear();
            return;
        }

        const list = (Array.isArray(prefixes) ? prefixes : [prefixes]).filter(Boolean);
        if (list.length === 0) return;

        for (const key of Array.from(this.cache.keys())) {
            if (list.some((prefix) => key.includes(prefix))) {
                this.cache.delete(key);
                this.keyVersions.set(key, (this.keyVersions.get(key) ?? 0) + 1);
            }
        }
        for (const key of Array.from(this.inflight.keys())) {
            if (list.some((prefix) => key.includes(prefix))) {
                this.inflight.delete(key);
                this.keyVersions.set(key, (this.keyVersions.get(key) ?? 0) + 1);
            }
        }
    }

    size(): number {
        return this.cache.size;
    }
}

export const apiRequestCache = new RequestCache({
    defaultTtlMs: 25_000,
    maxEntries: 120,
});
