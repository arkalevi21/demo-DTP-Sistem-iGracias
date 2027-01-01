import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
    getFileExtensionLabel,
    getSafeExternalUrl,
    getSafeInternalRedirectPath,
    isInlineImageUrl,
    isInlinePdfUrl,
    normalizeHttpUrlInput,
} from '../urlHelper.ts';

describe('urlHelper', () => {
    it('allows safe http, https, and single-slash relative URLs', () => {
        assert.equal(getSafeExternalUrl('https://github.com/smktelkom/dtp'), 'https://github.com/smktelkom/dtp');
        assert.equal(getSafeExternalUrl('http://localhost:8000/storage/a.pdf'), 'http://localhost:8000/storage/a.pdf');
        assert.equal(getSafeExternalUrl('/storage/sertifikat/juara.pdf'), '/storage/sertifikat/juara.pdf');
        assert.equal(getSafeExternalUrl('github.com/demo/app'), 'https://github.com/demo/app');
    });

    it('blocks dangerous URL schemes and protocol-relative open redirects', () => {
        assert.equal(getSafeExternalUrl('javascript:alert(1)'), null);
        assert.equal(getSafeExternalUrl('JaVaScRiPt:alert(document.cookie)'), null);
        assert.equal(getSafeExternalUrl('java\u0000script:alert(1)'), null);
        assert.equal(getSafeExternalUrl('data:text/html,<script>alert(1)</script>'), null);
        assert.equal(getSafeExternalUrl('vbscript:msgbox(1)'), null);
        assert.equal(getSafeExternalUrl('//evil.example/phish'), null);
        assert.equal(getSafeExternalUrl('/\\evil.example/phish'), null);
        assert.equal(getSafeExternalUrl('user@evil.example'), null);
        assert.equal(normalizeHttpUrlInput('user@evil.example'), null);
        assert.equal(getSafeExternalUrl(''), null);
        assert.equal(getSafeExternalUrl('#'), null);
    });

    it('normalizes valid form HTTP/HTTPS URLs and rejects invalid ones', () => {
        assert.equal(normalizeHttpUrlInput('https://drive.google.com/file/d/abc'), 'https://drive.google.com/file/d/abc');
        assert.equal(normalizeHttpUrlInput('github.com/arkalevi/dtp'), 'https://github.com/arkalevi/dtp');
        assert.equal(normalizeHttpUrlInput('http://example.com/demo'), 'http://example.com/demo');
        assert.equal(normalizeHttpUrlInput('bukan-url'), null);
        assert.equal(normalizeHttpUrlInput('ada spasi.com/abc'), null);
        assert.equal(normalizeHttpUrlInput('javascript:alert(1)'), null);
        assert.equal(normalizeHttpUrlInput('/storage/relative.pdf'), null);
        assert.equal(normalizeHttpUrlInput('   '), null);
    });

    it('detects inline PDFs and images strictly without matching office/archive files in /storage/', () => {
        assert.equal(isInlinePdfUrl('https://dtp.example/storage/lampiran_materi/modul.pdf'), true);
        assert.equal(isInlinePdfUrl('/storage/lampiran_materi/modul.PDF?v=2'), true);
        assert.equal(isInlinePdfUrl('data:application/pdf;base64,JVBERi0='), true);
        assert.equal(isInlinePdfUrl('https://dtp.example/storage/lampiran_materi/slide.pptx'), false);
        assert.equal(isInlinePdfUrl('https://dtp.example/storage/lampiran_materi/modul.docx'), false);
        assert.equal(isInlinePdfUrl('https://dtp.example/storage/lampiran_materi/praktik.zip'), false);
        assert.equal(isInlinePdfUrl('https://dtp.example/storage/lampiran_materi/topologi.pkt'), false);

        assert.equal(isInlineImageUrl('https://dtp.example/storage/lampiran_materi/diagram.png'), true);
        assert.equal(isInlineImageUrl('https://dtp.example/storage/lampiran_materi/foto.jpeg?t=1'), true);
        assert.equal(isInlineImageUrl('https://dtp.example/storage/lampiran_materi/slide.pptx'), false);

        assert.equal(getFileExtensionLabel('/storage/lampiran_materi/materi.pptx?t=123'), 'PPTX');
        assert.equal(getFileExtensionLabel('https://github.com/smk/repo'), '');
    });

    it('blocks open redirect variants in internal redirect path validation', () => {
        assert.equal(getSafeInternalRedirectPath('/materials/123?tab=modul'), '/materials/123?tab=modul');
        assert.equal(getSafeInternalRedirectPath('/'), '/');
        assert.equal(getSafeInternalRedirectPath('//evil.example/phish'), '/');
        assert.equal(getSafeInternalRedirectPath('/\\evil.example/phish'), '/');
        assert.equal(getSafeInternalRedirectPath('/login?redirect=/users'), '/');
        assert.equal(getSafeInternalRedirectPath('https://evil.example'), '/');
        assert.equal(getSafeInternalRedirectPath(''), '/');
    });
});
