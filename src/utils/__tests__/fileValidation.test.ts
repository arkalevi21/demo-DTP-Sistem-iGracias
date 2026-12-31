import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
    IMAGE_UPLOAD_EXTENSIONS,
    PROOF_UPLOAD_EXTENSIONS,
    isValidUsernameFormat,
    validateUploadFile,
} from '../fileValidation.ts';

describe('fileValidation', () => {
    it('rejects empty 0-byte files and oversized files', () => {
        const emptyErr = validateUploadFile(
            { name: 'foto.png', size: 0, type: 'image/png' },
            { allowedExtensions: IMAGE_UPLOAD_EXTENSIONS, maxSizeMb: 5, label: 'Foto' }
        );
        assert.ok(emptyErr?.includes('kosong'));

        const bigErr = validateUploadFile(
            { name: 'foto.png', size: 6 * 1024 * 1024, type: 'image/png' },
            { allowedExtensions: IMAGE_UPLOAD_EXTENSIONS, maxSizeMb: 5, label: 'Foto' }
        );
        assert.ok(bigErr?.includes('5 MB'));
    });

    it('rejects unsupported or dangerous extensions like svg/html/php', () => {
        const svgErr = validateUploadFile(
            { name: 'avatar.svg', size: 1024, type: 'image/svg+xml' },
            { allowedExtensions: IMAGE_UPLOAD_EXTENSIONS, maxSizeMb: 5, label: 'Foto Profil' }
        );
        assert.ok(svgErr?.includes('tidak didukung'));

        const exeErr = validateUploadFile(
            { name: 'payload.exe', size: 2048, type: 'application/octet-stream' },
            { allowedExtensions: PROOF_UPLOAD_EXTENSIONS, maxSizeMb: 5, label: 'Bukti' }
        );
        assert.ok(exeErr?.includes('tidak didukung'));

        const dotfileErr = validateUploadFile(
            { name: '.png', size: 1024, type: 'image/png' },
            { allowedExtensions: IMAGE_UPLOAD_EXTENSIONS, maxSizeMb: 5, label: 'Foto' }
        );
        assert.ok(dotfileErr?.includes('tidak didukung'));

        const validPdf = validateUploadFile(
            { name: 'surat-izin.PDF', size: 120 * 1024, type: 'application/pdf' },
            { allowedExtensions: PROOF_UPLOAD_EXTENSIONS, maxSizeMb: 5, label: 'Bukti' }
        );
        assert.equal(validPdf, null);
    });

    it('validates username rules cleanly', () => {
        assert.equal(isValidUsernameFormat('arya.pramudya'), true);
        assert.equal(isValidUsernameFormat('guru_01'), true);
        assert.equal(isValidUsernameFormat('ab'), false);
        assert.equal(isValidUsernameFormat('nama spasi'), false);
        assert.equal(isValidUsernameFormat('user@mail'), false);
    });
});
