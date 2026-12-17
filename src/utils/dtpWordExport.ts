import type { FileChild } from 'docx';
import {
    prepareBidangJurnalDataset,
    prepareBidangNilaiDataset,
    type BidangExportSectionInput,
} from '@/utils/dtpDocxExports';

const HEADER_BLUE_FILL = 'BDD6EE';

const TABLE_BORDERS = {
    top: { style: 'single' as const, size: 4, color: '000000' },
    bottom: { style: 'single' as const, size: 4, color: '000000' },
    left: { style: 'single' as const, size: 4, color: '000000' },
    right: { style: 'single' as const, size: 4, color: '000000' },
    insideHorizontal: { style: 'single' as const, size: 4, color: '000000' },
    insideVertical: { style: 'single' as const, size: 4, color: '000000' },
};

let cachedKopSuratBytes: Uint8Array | null | undefined;

async function loadKopSuratImageBytes(): Promise<Uint8Array | null> {
    if (cachedKopSuratBytes !== undefined) return cachedKopSuratBytes;
    if (typeof window === 'undefined') {
        cachedKopSuratBytes = null;
        return null;
    }
    try {
        const res = await fetch('/kop-surat-dtp.jpg');
        if (!res.ok) {
            cachedKopSuratBytes = null;
            return null;
        }
        const buf = await res.arrayBuffer();
        cachedKopSuratBytes = new Uint8Array(buf);
        return cachedKopSuratBytes;
    } catch {
        cachedKopSuratBytes = null;
        return null;
    }
}

function triggerBlobDownload(filename: string, blob: Blob) {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const cleaned = (filename.trim().replace(/[^a-zA-Z0-9._-]+/g, '_') || 'dokumen').replace(/\.docx$/i, '') + '.docx';
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', cleaned);
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function buildJurnalDocxBuffer(params: {
    sections: BidangExportSectionInput[];
    tahunPelajaran?: string;
    periodeLabel?: string;
    kopSuratBytes?: Uint8Array | null;
}): Promise<Uint8Array> {
    const docx = await import('docx');
    const {
        Document,
        Packer,
        Paragraph,
        TextRun,
        Table,
        TableRow,
        TableCell,
        WidthType,
        AlignmentType,
        VerticalAlign,
        PageOrientation,
        ShadingType,
        Header,
        ImageRun,
        HorizontalPositionRelativeFrom,
        VerticalPositionRelativeFrom,
        TextWrappingType,
    } = docx;

    const { sections, tahunPelajaran = '2026/2027', periodeLabel } = params;
    const kopBytes = params.kopSuratBytes !== undefined ? params.kopSuratBytes : await loadKopSuratImageBytes();

    const makeCell = (
        text: string,
        opts: {
            bold?: boolean;
            center?: boolean;
            colSpan?: number;
            rowSpan?: number;
            shading?: string;
            widthPct?: number;
            fontSize?: number;
        } = {}
    ) => {
        const lines = String(text || '').split('\n');
        return new TableCell({
            columnSpan: opts.colSpan,
            rowSpan: opts.rowSpan,
            verticalAlign: VerticalAlign.CENTER,
            width: opts.widthPct ? { size: opts.widthPct, type: WidthType.PERCENTAGE } : undefined,
            shading: opts.shading ? { type: ShadingType.CLEAR, color: 'auto', fill: opts.shading } : undefined,
            margins: { top: 55, bottom: 55, left: 75, right: 75 },
            children: lines.map(
                (line) =>
                    new Paragraph({
                        alignment: opts.center ? AlignmentType.CENTER : AlignmentType.LEFT,
                        spacing: { before: 0, after: 0 },
                        children: [
                            new TextRun({
                                text: line,
                                bold: opts.bold,
                                size: opts.fontSize ?? 18,
                                font: 'Calibri',
                            }),
                        ],
                    })
            ),
        });
    };

    const children: FileChild[] = [];
    const monthHeading = periodeLabel ? periodeLabel.replace(/^Periode:\s*/i, '') : 'November';

    sections.forEach((sec, idx) => {
        const data = prepareBidangJurnalDataset(sec);

        children.push(
            new Paragraph({
                pageBreakBefore: idx > 0,
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20 },
                children: [new TextRun({ text: 'DAFTAR HADIR DAN JURNAL DTP', bold: true, size: 22, font: 'Calibri' })],
            }),
            new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20 },
                children: [new TextRun({ text: `TAHUN PELAJARAN ${tahunPelajaran}`, bold: true, size: 22, font: 'Calibri' })],
            }),
            new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 80 },
                children: [new TextRun({ text: data.bidangName.toUpperCase(), bold: true, size: 22, font: 'Calibri' })],
            }),
            new Paragraph({
                alignment: AlignmentType.LEFT,
                spacing: { before: 0, after: 80 },
                children: [new TextRun({ text: monthHeading, bold: true, size: 22, font: 'Calibri' })],
            })
        );

        const hadirTable = new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: TABLE_BORDERS,
            rows: [
                new TableRow({
                    tableHeader: true,
                    children: [
                        makeCell('NO', { bold: true, center: true, rowSpan: 2, shading: HEADER_BLUE_FILL, widthPct: 5 }),
                        makeCell('NIS', { bold: true, center: true, rowSpan: 2, shading: HEADER_BLUE_FILL, widthPct: 12 }),
                        makeCell('NAMA', { bold: true, center: true, rowSpan: 2, shading: HEADER_BLUE_FILL, widthPct: 26 }),
                        makeCell('KELAS', { bold: true, center: true, rowSpan: 2, shading: HEADER_BLUE_FILL, widthPct: 12 }),
                        makeCell('ABSEN INTERNAL\nPERTEMUAN KE -', {
                            bold: true,
                            center: true,
                            colSpan: data.internalSlots,
                            shading: HEADER_BLUE_FILL,
                            fontSize: 16,
                        }),
                        makeCell('ABSEN EXTERNAL\nPERTEMUAN KE -', {
                            bold: true,
                            center: true,
                            colSpan: data.industrySlots,
                            shading: HEADER_BLUE_FILL,
                            fontSize: 16,
                        }),
                    ],
                }),
                new TableRow({
                    tableHeader: true,
                    children: [
                        ...Array.from({ length: data.internalSlots }, (_, i) =>
                            makeCell(String(i + 1), { bold: true, center: true, fontSize: 16 })
                        ),
                        ...Array.from({ length: data.industrySlots }, (_, i) =>
                            makeCell(String(i + 1), { bold: true, center: true, fontSize: 16 })
                        ),
                    ],
                }),
                ...data.hadirRows.map(
                    (row) =>
                        new TableRow({
                            children: [
                                makeCell(String(row.no), { center: true, fontSize: 18 }),
                                makeCell(row.nis, { fontSize: 18 }),
                                makeCell(row.nama, { fontSize: 18 }),
                                makeCell(row.kelas, { center: true, fontSize: 18 }),
                                ...row.internalAtt.map((a) => makeCell(a, { center: true, fontSize: 18 })),
                                ...row.industryAtt.map((a) => makeCell(a, { center: true, fontSize: 18 })),
                            ],
                        })
                ),
            ],
        });

        children.push(hadirTable);

        // Tabel 2: JURNAL DTP (mengikuti struktur Jurnal.docx)
        children.push(
            new Paragraph({
                pageBreakBefore: true,
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20 },
                children: [new TextRun({ text: 'JURNAL DTP', bold: true, size: 22, font: 'Calibri' })],
            }),
            new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20 },
                children: [new TextRun({ text: `TAHUN PELAJARAN ${tahunPelajaran}`, bold: true, size: 22, font: 'Calibri' })],
            }),
            new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 120 },
                children: [new TextRun({ text: data.bidangName.toUpperCase(), bold: true, size: 22, font: 'Calibri' })],
            })
        );

        const jurnalTable = new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: TABLE_BORDERS,
            rows: [
                new TableRow({
                    tableHeader: true,
                    children: [
                        makeCell('PERTEMUAN\nKe -', { bold: true, center: true, widthPct: 10, fontSize: 16 }),
                        makeCell('TGL/BULAN/\nTAHUN', { bold: true, center: true, widthPct: 13, fontSize: 16 }),
                        makeCell('NAMA MENTOR\nINTERNAL & INDUSTRI', { bold: true, center: true, widthPct: 21, fontSize: 16 }),
                        makeCell('MATERI YANG\nDIBERIKAN GURU\nINTERNAL', { bold: true, center: true, widthPct: 21, fontSize: 16 }),
                        makeCell('MATERI YANG\nDIBERIKAN MENTOR\nINDUSTRI', { bold: true, center: true, widthPct: 21, fontSize: 16 }),
                        makeCell('PARAF\nINTERNAL', { bold: true, center: true, widthPct: 7, fontSize: 16 }),
                        makeCell('PARAF\nINDUSTRI', { bold: true, center: true, widthPct: 7, fontSize: 16 }),
                    ],
                }),
                ...data.jurnalRows.map(
                    (jr) =>
                        new TableRow({
                            children: [
                                makeCell(String(jr.pertemuan), { center: true, fontSize: 17 }),
                                makeCell(jr.tanggal, { fontSize: 16 }),
                                makeCell(jr.mentor, { fontSize: 16 }),
                                makeCell(jr.materiInternal, { fontSize: 16 }),
                                makeCell(jr.materiIndustri, { fontSize: 16 }),
                                makeCell(jr.parafInternal, { center: true, fontSize: 16 }),
                                makeCell(jr.parafIndustri, { center: true, fontSize: 16 }),
                            ],
                        })
                ),
            ],
        });

        children.push(jurnalTable);
    });

    const headerObj = kopBytes
        ? {
              default: new Header({
                  children: [
                      new Paragraph({
                          spacing: { before: 0, after: 0 },
                          children: [
                              new ImageRun({
                                  type: 'jpg',
                                  data: kopBytes,
                                  transformation: { width: 794, height: 184 },
                                  floating: {
                                      horizontalPosition: {
                                          relative: HorizontalPositionRelativeFrom.PAGE,
                                          offset: 0,
                                      },
                                      verticalPosition: {
                                          relative: VerticalPositionRelativeFrom.PAGE,
                                          offset: 0,
                                      },
                                      behindDocument: true,
                                      allowOverlap: true,
                                      layoutInCell: true,
                                      wrap: {
                                          type: TextWrappingType.NONE,
                                      },
                                  },
                              }),
                          ],
                      }),
                  ],
              }),
          }
        : undefined;

    const doc = new Document({
        sections: [
            {
                properties: {
                    page: {
                        size: {
                            orientation: PageOrientation.PORTRAIT,
                            width: 11906,
                            height: 16838,
                        },
                        margin: {
                            top: kopBytes ? 2860 : 1200,
                            right: 991,
                            bottom: 851,
                            left: 1100,
                            header: 400,
                        },
                    },
                },
                headers: headerObj,
                children,
            },
        ],
    });

    const ab = await Packer.toArrayBuffer(doc);
    return new Uint8Array(ab);
}

export async function buildNilaiDocxBuffer(params: {
    sections: BidangExportSectionInput[];
    tahunPelajaran?: string;
    periodeLabel?: string;
}): Promise<Uint8Array> {
    const docx = await import('docx');
    const {
        Document,
        Packer,
        Paragraph,
        TextRun,
        Table,
        TableRow,
        TableCell,
        WidthType,
        AlignmentType,
        VerticalAlign,
        PageOrientation,
        ShadingType,
    } = docx;

    const { sections, tahunPelajaran = '2026/2027', periodeLabel } = params;

    const makeCell = (
        text: string,
        opts: {
            bold?: boolean;
            center?: boolean;
            colSpan?: number;
            rowSpan?: number;
            shading?: string;
            widthPct?: number;
            fontSize?: number;
        } = {}
    ) => {
        const lines = String(text || '').split('\n');
        return new TableCell({
            columnSpan: opts.colSpan,
            rowSpan: opts.rowSpan,
            verticalAlign: VerticalAlign.CENTER,
            width: opts.widthPct ? { size: opts.widthPct, type: WidthType.PERCENTAGE } : undefined,
            shading: opts.shading ? { type: ShadingType.CLEAR, color: 'auto', fill: opts.shading } : undefined,
            margins: { top: 55, bottom: 55, left: 70, right: 70 },
            children: lines.map(
                (line) =>
                    new Paragraph({
                        alignment: opts.center ? AlignmentType.CENTER : AlignmentType.LEFT,
                        spacing: { before: 0, after: 0 },
                        children: [
                            new TextRun({
                                text: line,
                                bold: opts.bold,
                                size: opts.fontSize ?? 17,
                                font: 'Calibri',
                            }),
                        ],
                    })
            ),
        });
    };

    const children: FileChild[] = [];

    sections.forEach((sec, idx) => {
        const data = prepareBidangNilaiDataset({
            bidangName: sec.bidangName,
            students: sec.students,
            journals: sec.journals,
        });

        children.push(
            new Paragraph({
                pageBreakBefore: idx > 0,
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20 },
                children: [new TextRun({ text: 'DAFTAR NILAI', bold: true, size: 22, font: 'Calibri' })],
            }),
            new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20 },
                children: [new TextRun({ text: `TAHUN PELAJARAN ${tahunPelajaran}`, bold: true, size: 22, font: 'Calibri' })],
            }),
            new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: periodeLabel ? 20 : 120 },
                children: [new TextRun({ text: data.bidangName.toUpperCase(), bold: true, size: 22, font: 'Calibri' })],
            })
        );

        if (periodeLabel) {
            children.push(
                new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: 100 },
                    children: [new TextRun({ text: periodeLabel, italics: true, size: 18, font: 'Calibri' })],
                })
            );
        }

        const table = new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: TABLE_BORDERS,
            rows: [
                new TableRow({
                    tableHeader: true,
                    children: [
                        makeCell('NO', { bold: true, center: true, rowSpan: 2, shading: HEADER_BLUE_FILL, widthPct: 4 }),
                        makeCell('NAMA', { bold: true, center: true, rowSpan: 2, shading: HEADER_BLUE_FILL, widthPct: 16 }),
                        makeCell('KELAS', { bold: true, center: true, rowSpan: 2, shading: HEADER_BLUE_FILL, widthPct: 7 }),
                        makeCell('MENTOR INTERNAL\nMATERI YANG DINILAI', {
                            bold: true,
                            center: true,
                            colSpan: data.internalSlots,
                            shading: HEADER_BLUE_FILL,
                            fontSize: 16,
                        }),
                        makeCell('MENTOR EXTERNAL\nMATERI YANG DINILAI', {
                            bold: true,
                            center: true,
                            colSpan: data.industrySlots,
                            shading: HEADER_BLUE_FILL,
                            fontSize: 16,
                        }),
                        makeCell('HASIL AKUMULASI\n(50:50)', {
                            bold: true,
                            center: true,
                            rowSpan: 2,
                            shading: HEADER_BLUE_FILL,
                            widthPct: 11,
                            fontSize: 16,
                        }),
                    ],
                }),
                new TableRow({
                    tableHeader: true,
                    children: [
                        ...data.internalHeaders.map((h) => makeCell(h, { bold: true, center: true, fontSize: 14 })),
                        ...data.industryHeaders.map((h) => makeCell(h, { bold: true, center: true, fontSize: 14 })),
                    ],
                }),
                ...data.rows.map(
                    (row) =>
                        new TableRow({
                            children: [
                                makeCell(String(row.no), { center: true }),
                                makeCell(row.nama),
                                makeCell(row.kelas, { center: true }),
                                ...row.internalCells.map((c) => makeCell(c, { fontSize: 14 })),
                                ...row.industryCells.map((c) => makeCell(c, { fontSize: 14 })),
                                makeCell(row.combinedSummary, { bold: true, center: true, fontSize: 15 }),
                            ],
                        })
                ),
            ],
        });

        children.push(table);
    });

    const doc = new Document({
        sections: [
            {
                properties: {
                    page: {
                        size: {
                            orientation: PageOrientation.LANDSCAPE,
                            width: 16838,
                            height: 11906,
                        },
                        margin: { top: 1000, right: 678, bottom: 991, left: 851 },
                    },
                },
                children,
            },
        ],
    });

    const ab = await Packer.toArrayBuffer(doc);
    return new Uint8Array(ab);
}

export async function downloadJurnalDocx(
    filename: string,
    params: {
        sections: BidangExportSectionInput[];
        tahunPelajaran?: string;
        periodeLabel?: string;
    }
): Promise<void> {
    const bytes = await buildJurnalDocxBuffer(params);
    const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    triggerBlobDownload(
        filename,
        new Blob([ab], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
    );
}

export async function downloadNilaiDocx(
    filename: string,
    params: {
        sections: BidangExportSectionInput[];
        tahunPelajaran?: string;
        periodeLabel?: string;
    }
): Promise<void> {
    const bytes = await buildNilaiDocxBuffer(params);
    const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    triggerBlobDownload(
        filename,
        new Blob([ab], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
    );
}
