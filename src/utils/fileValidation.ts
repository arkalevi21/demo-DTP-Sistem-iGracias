export const IMAGE_UPLOAD_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'] as const;
export const PROOF_UPLOAD_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'pdf'] as const;
export const PRACTICE_FILE_EXTENSIONS = ['pdf', 'doc', 'docx', 'jpg', 'jpeg', 'png', 'webp'] as const;
export const SPREADSHEET_UPLOAD_EXTENSIONS = ['xlsx', 'xls', 'csv'] as const;
export const MATERIAL_UPLOAD_EXTENSIONS = [
    'pdf',
    'doc',
    'docx',
    'ppt',
    'pptx',
    'zip',
    'rar',
    'sql',
    'pkt',
    'txt',
    'csv',
    'mp4',
    'webm',
    'jpg',
    'jpeg',
    'png',
    'webp',
] as const;

export interface FileValidationOptions {
    allowedExtensions: readonly string[];
    maxSizeMb: number;
    label?: string;
}

/**
 * Memvalidasi berkas unggahan (ukuran 0-byte, batas maksimal MB, dan ekstensi yang diizinkan).
 * Mengembalikan pesan error berbahasa Indonesia jika tidak valid, atau null jika lolos.
 */
export function validateUploadFile(
    file: Pick<File, 'name' | 'size' | 'type'>,
    options: FileValidationOptions
): string | null {
    const label = options.label || 'Berkas';
    const fileName = (file.name || '').trim();

    if (!fileName) {
        return `${label} tidak memiliki nama berkas yang valid.`;
    }

    if (file.size <= 0) {
        return `${label} "${fileName}" kosong (0 byte). Silakan pilih berkas lain.`;
    }

    const maxBytes = options.maxSizeMb * 1024 * 1024;
    if (file.size > maxBytes) {
        return `Ukuran ${label.toLowerCase()} "${fileName}" melebihi batas maksimal ${options.maxSizeMb} MB.`;
    }

    const dotIndex = fileName.lastIndexOf('.');
    const ext = dotIndex >= 0 ? fileName.slice(dotIndex + 1).toLowerCase() : '';
    const allowedSet = new Set(options.allowedExtensions.map((e) => e.toLowerCase()));

    if (!ext || !allowedSet.has(ext)) {
        const formatList = options.allowedExtensions.map((e) => `.${e}`).join(', ');
        return `Format ${label.toLowerCase()} "${fileName}" tidak didukung. Gunakan format: ${formatList}.`;
    }

    return null;
}

/**
 * Memvalidasi format username (3–50 karakter: huruf, angka, titik, garis bawah, atau tanda hubung).
 */
export function isValidUsernameFormat(username: string): boolean {
    return /^[a-zA-Z0-9._-]{3,50}$/.test(username.trim());
}
