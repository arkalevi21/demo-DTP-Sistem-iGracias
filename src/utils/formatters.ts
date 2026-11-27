/**
 * Utilitas pemformatan data untuk UI DTP System
 */

export function formatRupiah(amount: number): string {
    return new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
    }).format(amount);
}

export function formatIndonesianDate(dateString: string, includeDay = true): string {
    try {
        const date = new Date(dateString);
        if (isNaN(date.getTime())) return dateString;

        const options: Intl.DateTimeFormatOptions = {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
            ...(includeDay ? { weekday: 'long' } : {}),
        };
        return new Intl.DateTimeFormat('id-ID', options).format(date);
    } catch {
        return dateString;
    }
}

export function formatShortDate(dateString: string): string {
    try {
        const date = new Date(dateString);
        if (isNaN(date.getTime())) return dateString;

        return new Intl.DateTimeFormat('id-ID', {
            day: 'numeric',
            month: 'short',
        }).format(date);
    } catch {
        return dateString;
    }
}

export function formatPercentage(value: number): string {
    return `${Math.round(value)}%`;
}

