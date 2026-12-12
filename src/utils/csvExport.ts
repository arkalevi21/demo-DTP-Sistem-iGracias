const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;
const NUMERIC_LITERAL_RE = /^-?\d+(\.\d+)?$/;

/**
 * Mengamankan nilai sel CSV dari injeksi formula spreadsheet dan meng-escape delimiter/baris baru sesuai RFC 4180.
 */
export function sanitizeCsvCell(value: unknown, sanitizeFormulas = true): string {
    if (value === null || value === undefined) return '';
    let str = String(value);

    // Lindungi sel yang diawali karakter formula (kecuali angka negatif/desimal murni)
    if (sanitizeFormulas && FORMULA_PREFIX_RE.test(str) && !NUMERIC_LITERAL_RE.test(str.trim())) {
        str = `'${str}`;
    }

    if (/[",\r\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
    }

    return str;
}

/**
 * Menyusun konten CSV lengkap dengan BOM UTF-8 opsional agar terbaca rapi di Excel.
 */
export function buildCsvContent(
    headers: string[],
    rows: unknown[][],
    includeBom = true,
    sanitizeFormulas = true
): string {
    const lines = [
        headers.map((header) => sanitizeCsvCell(header, sanitizeFormulas)).join(','),
        ...rows.map((row) => row.map((cell) => sanitizeCsvCell(cell, sanitizeFormulas)).join(',')),
    ];
    const body = lines.join('\r\n');
    return includeBom ? `\uFEFF${body}` : body;
}

/**
 * Memastikan nama berkas selalu memiliki ekstensi .csv.
 */
export function normalizeCsvFilename(filename: string): string {
    const cleaned = filename.trim().replace(/[^a-zA-Z0-9._-]+/g, '_') || 'export';
    return cleaned.toLowerCase().endsWith('.csv') ? cleaned : `${cleaned}.csv`;
}

/**
 * Memicu unduhan berkas CSV di browser menggunakan Blob UTF-8 (aman untuk #, %, koma, dan baris baru).
 */
export function downloadCsv(filename: string, headers: string[], rows: unknown[][]): number {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
        return 0;
    }

    const csvString = buildCsvContent(headers, rows, true);
    const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', normalizeCsvFilename(filename));
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    return rows.length;
}
