/**
 * Helper ekspor & impor Excel (.xlsx / .xls / .csv) dengan dynamic import `xlsx`
 * agar bundle ~416 KB hanya diunduh saat pengguna benar-benar mengekspor/mengimpor.
 */

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;
const NUMERIC_LITERAL_RE = /^-?\d+(\.\d+)?$/;

/**
 * Mengamankan sel Excel dari injeksi formula spreadsheet namun tetap mempertahankan angka/boolean asli.
 */
export function sanitizeExcelCell(value: unknown): string | number | boolean {
    if (value === null || value === undefined) return '';
    if (typeof value === 'number') {
        return Number.isFinite(value) ? value : '';
    }
    if (typeof value === 'boolean') {
        return value;
    }
    const str = String(value);
    if (FORMULA_PREFIX_RE.test(str) && !NUMERIC_LITERAL_RE.test(str.trim())) {
        return `'${str}`;
    }
    return str;
}

/**
 * Memastikan nama berkas selalu memiliki ekstensi .xlsx dan bebas karakter bermasalah.
 */
export function normalizeExcelFilename(filename: string): string {
    const cleaned = filename.trim().replace(/[^a-zA-Z0-9._-]+/g, '_') || 'export';
    return cleaned.toLowerCase().endsWith('.xlsx') ? cleaned : `${cleaned.replace(/\.csv$/i, '')}.xlsx`;
}

function sanitizeSheetName(sheetName: string): string {
    const cleaned = sheetName.replace(/[:\\/?*[\]]/g, ' ').trim() || 'Data';
    return cleaned.slice(0, 31);
}

/**
 * Membangun buffer workbook .xlsx dari header dan baris data lengkap dengan lebar kolom otomatis.
 */
export async function buildExcelWorkbookBuffer(
    headers: string[],
    rows: unknown[][],
    sheetName = 'Data'
): Promise<Uint8Array> {
    const XLSX = await import('xlsx');
    const sanitizedHeaders = headers.map((header) => sanitizeExcelCell(header));
    const sanitizedRows = rows.map((row) => row.map((cell) => sanitizeExcelCell(cell)));
    const aoa: Array<Array<string | number | boolean>> = [sanitizedHeaders, ...sanitizedRows];

    const worksheet = XLSX.utils.aoa_to_sheet(aoa);
    const colWidths = headers.map((header, colIdx) => {
        let maxLen = String(header ?? '').length;
        for (const row of sanitizedRows) {
            const val = row[colIdx];
            const len = val === undefined || val === null ? 0 : String(val).length;
            if (len > maxLen) maxLen = len;
        }
        return { wch: Math.min(44, Math.max(12, maxLen + 3)) };
    });
    worksheet['!cols'] = colWidths;

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, sanitizeSheetName(sheetName));

    const out = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer | Uint8Array;
    return out instanceof Uint8Array ? out : new Uint8Array(out);
}

/**
 * Memicu unduhan berkas Excel (.xlsx) langsung di browser.
 */
export async function downloadExcel(
    filename: string,
    headers: string[],
    rows: unknown[][],
    sheetName = 'Data'
): Promise<number> {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
        return 0;
    }

    const buffer = await buildExcelWorkbookBuffer(headers, rows, sheetName);
    const blobBuffer = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer;
    const blob = new Blob([blobBuffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', normalizeExcelFilename(filename));
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    return rows.length;
}

/**
 * Mem-parsing berkas .xlsx, .xls, atau .csv dari ArrayBuffer/Uint8Array menjadi array 2D string ter-trim.
 */
export async function parseSpreadsheetBuffer(data: ArrayBuffer | Uint8Array): Promise<string[][]> {
    const XLSX = await import('xlsx');
    const workbook = XLSX.read(data, { type: 'array' });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) return [];

    const worksheet = workbook.Sheets[firstSheetName];
    if (!worksheet) return [];

    const matrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
        header: 1,
        defval: '',
        blankrows: false,
    });

    return matrix
        .map((row) => (Array.isArray(row) ? row.map((cell) => String(cell ?? '').trim()) : []))
        .filter((row) => row.some((cell) => cell.length > 0));
}
