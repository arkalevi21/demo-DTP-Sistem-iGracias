/**
 * Helper tipe-aman (tanpa `any`) untuk mengekstrak data dari respons API Laravel yang bervariasi.
 */

export type RawRecord = Record<string, unknown>;

export function asRecord(val: unknown): RawRecord {
    return val && typeof val === 'object' && !Array.isArray(val) ? (val as RawRecord) : {};
}

export function extractArray(res: unknown, ...keys: string[]): RawRecord[] {
    if (Array.isArray(res)) return res.map(asRecord);
    const obj = asRecord(res);
    if (Array.isArray(obj.data)) return obj.data.map(asRecord);
    const nestedData = asRecord(obj.data);
    for (const k of keys) {
        if (Array.isArray(obj[k])) return (obj[k] as unknown[]).map(asRecord);
        if (Array.isArray(nestedData[k])) return (nestedData[k] as unknown[]).map(asRecord);
    }
    return [];
}

export function extractRecord(res: unknown, ...keys: string[]): RawRecord | null {
    const obj = asRecord(res);
    const base = obj.data !== undefined && obj.data !== null && typeof obj.data === 'object' && !Array.isArray(obj.data)
        ? asRecord(obj.data)
        : obj;
    for (const k of keys) {
        if (base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) {
            return asRecord(base[k]);
        }
        if (obj[k] && typeof obj[k] === 'object' && !Array.isArray(obj[k])) {
            return asRecord(obj[k]);
        }
    }
    return Object.keys(base).length > 0 ? base : null;
}

export function str(val: unknown, fallback = ''): string {
    if (typeof val === 'string') return val;
    if (typeof val === 'number' || typeof val === 'boolean') return String(val);
    return fallback;
}

export function optStr(val: unknown): string | undefined {
    if (typeof val === 'string' && val.length > 0) return val;
    if (typeof val === 'number') return String(val);
    return undefined;
}
