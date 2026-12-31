import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { RequestCache } from '../requestCache.ts';

describe('RequestCache', () => {
    it('deduplicates concurrent in-flight requests for the same key', async () => {
        const cache = new RequestCache({ defaultTtlMs: 5000 });
        let calls = 0;

        const loader = async () => {
            calls += 1;
            await new Promise((r) => setTimeout(r, 15));
            return { count: 42 };
        };

        const [a, b, c] = await Promise.all([
            cache.run({ key: 'tok:/users', loader }),
            cache.run({ key: 'tok:/users', loader }),
            cache.run({ key: 'tok:/users', loader }),
        ]);

        assert.equal(calls, 1);
        assert.deepEqual(a, { count: 42 });
        assert.deepEqual(b, { count: 42 });
        assert.deepEqual(c, { count: 42 });
    });

    it('serves cached responses within TTL and re-fetches after expiration', async () => {
        const cache = new RequestCache({ defaultTtlMs: 1000 });
        let nowMs = 10_000;
        let calls = 0;

        const loader = async () => {
            calls += 1;
            return `res-${calls}`;
        };

        const first = await cache.run({ key: 'k', now: () => nowMs, loader });
        nowMs += 500;
        const second = await cache.run({ key: 'k', now: () => nowMs, loader });
        nowMs += 600;
        const third = await cache.run({ key: 'k', now: () => nowMs, loader });

        assert.equal(first, 'res-1');
        assert.equal(second, 'res-1');
        assert.equal(third, 'res-2');
        assert.equal(calls, 2);
    });

    it('invalidates cached entries and prevents stale in-flight reads from poisoning new generation', async () => {
        const cache = new RequestCache({ defaultTtlMs: 10_000 });
        let calls = 0;

        let resolveSlow!: (v: string) => void;
        const slowPromise = cache.run({
            key: 'k',
            loader: () =>
                new Promise<string>((res) => {
                    calls += 1;
                    resolveSlow = res;
                }),
        });

        cache.invalidate();
        resolveSlow('stale-value');
        const slowResult = await slowPromise;

        assert.equal(slowResult, 'stale-value');
        assert.equal(cache.size(), 0);

        const fresh = await cache.run({
            key: 'k',
            loader: async () => {
                calls += 1;
                return 'fresh-value';
            },
        });

        assert.equal(fresh, 'fresh-value');
        assert.equal(calls, 2);
    });

    it('invalidates only matching prefixes without clearing unrelated caches', async () => {
        const cache = new RequestCache({ defaultTtlMs: 10_000 });
        await cache.run({ key: 'tok:/users?role=siswa', loader: async () => 'users-1' });
        await cache.run({ key: 'tok:/portofolio', loader: async () => 'porto-1' });

        cache.invalidate(['/portofolio']);
        assert.equal(cache.size(), 1);

        let portoCalls = 0;
        const portoRes = await cache.run({
            key: 'tok:/portofolio',
            loader: async () => {
                portoCalls += 1;
                return 'porto-2';
            },
        });
        assert.equal(portoRes, 'porto-2');
        assert.equal(portoCalls, 1);

        let usersCalls = 0;
        const usersRes = await cache.run({
            key: 'tok:/users?role=siswa',
            loader: async () => {
                usersCalls += 1;
                return 'users-2';
            },
        });
        assert.equal(usersRes, 'users-1');
        assert.equal(usersCalls, 0);
    });

    it('prevents stale in-flight response from poisoning cache after prefix invalidation', async () => {
        const cache = new RequestCache({ defaultTtlMs: 10_000 });
        let calls = 0;

        let resolveSlow!: (v: string) => void;
        const slowPromise = cache.run({
            key: 'tok:/users?role=siswa',
            loader: () =>
                new Promise<string>((res) => {
                    calls += 1;
                    resolveSlow = res;
                }),
        });

        cache.invalidate(['/users']);
        resolveSlow('stale-users');
        const slowResult = await slowPromise;

        assert.equal(slowResult, 'stale-users');
        assert.equal(cache.size(), 0);

        const fresh = await cache.run({
            key: 'tok:/users?role=siswa',
            loader: async () => {
                calls += 1;
                return 'fresh-users';
            },
        });

        assert.equal(fresh, 'fresh-users');
        assert.equal(calls, 2);
    });
});
