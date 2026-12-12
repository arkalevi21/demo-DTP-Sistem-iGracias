import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC_ROOT = path.join(PROJECT_ROOT, 'src');
const CANDIDATE_EXTS = ['.ts', '.tsx', '.mts', '.js', '.mjs'];

function resolveFileCandidate(basePath) {
    if (fs.existsSync(basePath) && fs.statSync(basePath).isFile()) {
        return pathToFileURL(basePath).href;
    }
    for (const ext of CANDIDATE_EXTS) {
        const withExt = `${basePath}${ext}`;
        if (fs.existsSync(withExt) && fs.statSync(withExt).isFile()) {
            return pathToFileURL(withExt).href;
        }
    }
    if (fs.existsSync(basePath) && fs.statSync(basePath).isDirectory()) {
        for (const ext of CANDIDATE_EXTS) {
            const indexFile = path.join(basePath, `index${ext}`);
            if (fs.existsSync(indexFile) && fs.statSync(indexFile).isFile()) {
                return pathToFileURL(indexFile).href;
            }
        }
    }
    return null;
}

export async function resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
        const resolved = resolveFileCandidate(path.join(SRC_ROOT, specifier.slice(2)));
        if (resolved) {
            return { url: resolved, shortCircuit: true };
        }
    }

    if ((specifier.startsWith('./') || specifier.startsWith('../')) && context.parentURL?.startsWith('file:')) {
        const parentDir = path.dirname(fileURLToPath(context.parentURL));
        const resolved = resolveFileCandidate(path.resolve(parentDir, specifier));
        if (resolved) {
            return { url: resolved, shortCircuit: true };
        }
    }

    return nextResolve(specifier, context);
}
