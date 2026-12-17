const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;
const NUMERIC_LITERAL_RE = /^-?\d+(\.\d+)?$/;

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

export function normalizeExcelFilename(filename: string): string {
    const cleaned = filename.trim().replace(/[^a-zA-Z0-9._-]+/g, '_') || 'export';
    return cleaned.toLowerCase().endsWith('.xlsx') ? cleaned : `${cleaned.replace(/\.csv$/i, '')}.xlsx`;
}

function sanitizeSheetName(sheetName: string): string {
    const cleaned = sheetName.replace(/[:\\/?*[\]]/g, ' ').trim() || 'Data';
    return cleaned.slice(0, 31);
}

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

export interface MultiSheetExcelSpec {
    name: string;
    rows: unknown[][];
    merges?: Array<{ s: { r: number; c: number }; e: { r: number; c: number } }>;
    colWidths?: number[];
}

export async function buildMultiSheetExcelBuffer(sheets: MultiSheetExcelSpec[]): Promise<Uint8Array> {
    const XLSX = await import('xlsx');
    const workbook = XLSX.utils.book_new();

    for (const sheet of sheets) {
        const sanitizedRows = sheet.rows.map((row) => row.map((cell) => sanitizeExcelCell(cell)));
        const worksheet = XLSX.utils.aoa_to_sheet(sanitizedRows);

        if (sheet.merges && sheet.merges.length > 0) {
            worksheet['!merges'] = sheet.merges;
        }

        if (sheet.colWidths && sheet.colWidths.length > 0) {
            worksheet['!cols'] = sheet.colWidths.map((wch) => ({ wch }));
        } else {
            const maxCols = sanitizedRows.reduce((m, r) => Math.max(m, r.length), 0);
            worksheet['!cols'] = Array.from({ length: maxCols }, (_, colIdx) => {
                let maxLen = 8;
                for (const row of sanitizedRows) {
                    const val = row[colIdx];
                    const len = val === undefined || val === null ? 0 : String(val).length;
                    if (len > maxLen) maxLen = len;
                }
                return { wch: Math.min(48, Math.max(10, maxLen + 3)) };
            });
        }

        XLSX.utils.book_append_sheet(workbook, worksheet, sanitizeSheetName(sheet.name));
    }

    const out = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer | Uint8Array;
    return out instanceof Uint8Array ? out : new Uint8Array(out);
}

export async function downloadMultiSheetExcel(
    filename: string,
    sheets: MultiSheetExcelSpec[]
): Promise<number> {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
        return 0;
    }

    const buffer = await buildMultiSheetExcelBuffer(sheets);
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

    return sheets.length;
}

export interface SpreadsheetSheetData {
    name: string;
    rows: string[][];
}

function sheetToMatrix(XLSX: typeof import('xlsx'), worksheet: import('xlsx').WorkSheet): string[][] {
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
        header: 1,
        defval: '',
        blankrows: false,
    });

    return matrix
        .map((row) => (Array.isArray(row) ? row.map((cell) => String(cell ?? '').trim()) : []))
        .filter((row) => row.some((cell) => cell.length > 0));
}

export async function parseSpreadsheetWorkbook(data: ArrayBuffer | Uint8Array): Promise<SpreadsheetSheetData[]> {
    const XLSX = await import('xlsx');
    const workbook = XLSX.read(data, { type: 'array' });

    const sheets: SpreadsheetSheetData[] = [];
    for (const name of workbook.SheetNames) {
        const worksheet = workbook.Sheets[name];
        if (!worksheet) continue;
        const rows = sheetToMatrix(XLSX, worksheet);
        if (rows.length > 0) {
            sheets.push({ name, rows });
        }
    }
    return sheets;
}

export async function parseSpreadsheetBuffer(data: ArrayBuffer | Uint8Array): Promise<string[][]> {
    const sheets = await parseSpreadsheetWorkbook(data);
    return sheets[0]?.rows ?? [];
}
