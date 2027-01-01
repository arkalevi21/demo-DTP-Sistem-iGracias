import type { Cell, CellObject, Row } from 'write-excel-file/universal-single-thread';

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

function toTypedCell(val: string | number | boolean): CellObject {
    if (typeof val === 'number') {
        return { type: Number, value: val };
    }
    if (typeof val === 'boolean') {
        return { type: Boolean, value: val };
    }
    return { type: String, value: val };
}

function buildRowsWithMerges(
    sanitizedRows: Array<Array<string | number | boolean>>,
    merges?: Array<{ s: { r: number; c: number }; e: { r: number; c: number } }>
): Row[] {
    const rowCount = sanitizedRows.length;
    const maxCols = sanitizedRows.reduce((m, r) => Math.max(m, r.length), 0);
    const grid: Cell[][] = Array.from({ length: rowCount }, (_, rIdx) => {
        const row = sanitizedRows[rIdx] || [];
        return Array.from({ length: maxCols }, (_, cIdx) => {
            const val = row[cIdx];
            return val === undefined ? { type: String, value: '' } : toTypedCell(val);
        });
    });

    if (merges && merges.length > 0) {
        for (const m of merges) {
            if (m.s.r < 0 || m.s.c < 0 || m.s.r >= rowCount || m.s.c >= maxCols) continue;
            const span = Math.max(1, m.e.c - m.s.c + 1);
            const rowSpan = Math.max(1, m.e.r - m.s.r + 1);
            const baseCell = grid[m.s.r][m.s.c];
            const cellObj: CellObject =
                baseCell && typeof baseCell === 'object' && !(baseCell instanceof Date)
                    ? { ...baseCell }
                    : { type: String, value: baseCell == null ? '' : String(baseCell) };
            if (span > 1) cellObj.columnSpan = span;
            if (rowSpan > 1) cellObj.rowSpan = rowSpan;
            grid[m.s.r][m.s.c] = cellObj;

            for (let r = m.s.r; r <= Math.min(m.e.r, rowCount - 1); r++) {
                for (let c = m.s.c; c <= Math.min(m.e.c, maxCols - 1); c++) {
                    if (r === m.s.r && c === m.s.c) continue;
                    grid[r][c] = null;
                }
            }
        }
    }

    return grid;
}

export async function buildExcelWorkbookBuffer(
    headers: string[],
    rows: unknown[][],
    sheetName = 'Data'
): Promise<Uint8Array> {
    const { default: writeXlsxFile } = await import('write-excel-file/universal-single-thread');
    const sanitizedHeaders = headers.map((header) => sanitizeExcelCell(header));
    const sanitizedRows = rows.map((row) => row.map((cell) => sanitizeExcelCell(cell)));
    const aoa: Array<Array<string | number | boolean>> = [sanitizedHeaders, ...sanitizedRows];

    const columns = headers.map((header, colIdx) => {
        let maxLen = String(header ?? '').length;
        for (const row of sanitizedRows) {
            const val = row[colIdx];
            const len = val === undefined || val === null ? 0 : String(val).length;
            if (len > maxLen) maxLen = len;
        }
        return { width: Math.min(44, Math.max(12, maxLen + 3)) };
    });

    const data = buildRowsWithMerges(aoa);
    const arrayBuffer = await writeXlsxFile(data, {
        sheet: sanitizeSheetName(sheetName),
        columns,
    }).toArrayBuffer();

    return new Uint8Array(arrayBuffer);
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
    const { default: writeXlsxFile } = await import('write-excel-file/universal-single-thread');

    const sheetConfigs = sheets.map((sheet) => {
        const sanitizedRows = sheet.rows.map((row) => row.map((cell) => sanitizeExcelCell(cell)));
        const columns =
            sheet.colWidths && sheet.colWidths.length > 0
                ? sheet.colWidths.map((width) => ({ width }))
                : (() => {
                      const maxCols = sanitizedRows.reduce((m, r) => Math.max(m, r.length), 0);
                      return Array.from({ length: maxCols }, (_, colIdx) => {
                          let maxLen = 8;
                          for (const row of sanitizedRows) {
                              const val = row[colIdx];
                              const len = val === undefined || val === null ? 0 : String(val).length;
                              if (len > maxLen) maxLen = len;
                          }
                          return { width: Math.min(48, Math.max(10, maxLen + 3)) };
                      });
                  })();

        return {
            sheet: sanitizeSheetName(sheet.name),
            data: buildRowsWithMerges(sanitizedRows, sheet.merges),
            columns,
        };
    });

    const arrayBuffer = await writeXlsxFile(sheetConfigs).toArrayBuffer();
    return new Uint8Array(arrayBuffer);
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

function isZipBuffer(data: ArrayBuffer | Uint8Array): boolean {
    const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
    return bytes.byteLength >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b;
}

function parseDelimitedTextRows(text: string): string[][] {
    const cleaned = text.replace(/^\uFEFF/, '');
    const firstLine = cleaned.split(/\r?\n/)[0] || '';
    const delimiter = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';

    const rows: string[][] = [];
    let currentRow: string[] = [];
    let currentCell = '';
    let inQuotes = false;

    for (let i = 0; i < cleaned.length; i++) {
        const ch = cleaned[i];
        if (inQuotes) {
            if (ch === '"') {
                if (cleaned[i + 1] === '"') {
                    currentCell += '"';
                    i += 1;
                } else {
                    inQuotes = false;
                }
            } else {
                currentCell += ch;
            }
        } else if (ch === '"') {
            inQuotes = true;
        } else if (ch === delimiter) {
            currentRow.push(currentCell.trim());
            currentCell = '';
        } else if (ch === '\r' || ch === '\n') {
            if (ch === '\r' && cleaned[i + 1] === '\n') i += 1;
            currentRow.push(currentCell.trim());
            if (currentRow.some((cell) => cell.length > 0)) {
                rows.push(currentRow);
            }
            currentRow = [];
            currentCell = '';
        } else {
            currentCell += ch;
        }
    }

    if (currentCell.length > 0 || currentRow.length > 0) {
        currentRow.push(currentCell.trim());
        if (currentRow.some((cell) => cell.length > 0)) {
            rows.push(currentRow);
        }
    }

    return rows;
}

function cellValueToString(val: unknown): string {
    if (val === null || val === undefined) return '';
    if (val instanceof Date) return val.toISOString();
    return String(val).trim();
}

export async function parseSpreadsheetWorkbook(data: ArrayBuffer | Uint8Array): Promise<SpreadsheetSheetData[]> {
    if (!isZipBuffer(data)) {
        const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
        const text = new TextDecoder('utf-8').decode(bytes);
        const rows = parseDelimitedTextRows(text);
        return rows.length > 0 ? [{ name: 'CSV', rows }] : [];
    }

    const { default: readXlsxFile } = await import('read-excel-file/universal-single-thread');
    const parsedSheets = await readXlsxFile(data);

    const sheets: SpreadsheetSheetData[] = [];
    for (const s of parsedSheets) {
        const rows = s.data
            .map((row) => (Array.isArray(row) ? row.map(cellValueToString) : []))
            .filter((row) => row.some((cell) => cell.length > 0));
        if (rows.length > 0) {
            sheets.push({ name: s.sheet, rows });
        }
    }
    return sheets;
}

export async function parseSpreadsheetBuffer(data: ArrayBuffer | Uint8Array): Promise<string[][]> {
    const sheets = await parseSpreadsheetWorkbook(data);
    return sheets[0]?.rows ?? [];
}
