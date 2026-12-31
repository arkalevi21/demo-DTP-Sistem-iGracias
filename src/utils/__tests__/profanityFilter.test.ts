import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { containsProfanity } from '../profanityFilter.ts';

describe('profanityFilter', () => {
    it('detects common Indonesian, Javanese, and English profanity and obfuscations', () => {
        assert.equal(containsProfanity('anjing banget'), true);
        assert.equal(containsProfanity('jancok tenan'), true);
        assert.equal(containsProfanity('b4ngs@t'), true);
        assert.equal(containsProfanity('a.n.j.i.n.g'), true);
        assert.equal(containsProfanity('what the fuck'), true);
    });

    it('allows clean technical and Indonesian academic words without false positives', () => {
        assert.equal(containsProfanity('Analisis Klasifikasi Data'), false);
        assert.equal(containsProfanity('Assistant Network Engineer'), false);
        assert.equal(containsProfanity('Fullstack Laravel & Next.js'), false);
        assert.equal(containsProfanity('Klasifikasi Daun Jambu'), false);
    });
});
