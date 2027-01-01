export function getSafeInternalRedirectPath(rawPath?: string | null, fallback = '/'): string {
    if (!rawPath || typeof rawPath !== 'string') return fallback;
    const stripped = rawPath.replace(/[\u0000-\u001F\u007F]+/g, '').trim();
    if (
        !stripped ||
        !stripped.startsWith('/') ||
        stripped.startsWith('//') ||
        stripped.startsWith('/\\') ||
        stripped.startsWith('/login')
    ) {
        return fallback;
    }
    return stripped;
}

export function getSafeExternalUrl(rawUrl?: string | null): string | null {
    if (!rawUrl || typeof rawUrl !== 'string') return null;

    const stripped = rawUrl.replace(/[\u0000-\u001F\u007F]+/g, '').trim();
    if (!stripped || stripped === '#') return null;

    if (stripped.startsWith('//') || stripped.startsWith('/\\')) return null;

    if (stripped.startsWith('/')) {
        return stripped;
    }

    const schemeMatch = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(stripped);
    if (schemeMatch) {
        const scheme = schemeMatch[1].toLowerCase();
        if (scheme !== 'http' && scheme !== 'https') {
            return null;
        }
        try {
            const parsed = new URL(stripped);
            if (parsed.username || parsed.password) return null;
            return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : null;
        } catch {
            return null;
        }
    }

    try {
        const candidate = `https://${stripped}`;
        const parsed = new URL(candidate);
        if (parsed.username || parsed.password) return null;
        if (!parsed.hostname || !parsed.hostname.includes('.')) return null;
        return parsed.toString();
    } catch {
        return null;
    }
}

export function normalizeHttpUrlInput(rawUrl?: string | null): string | null {
    if (!rawUrl || typeof rawUrl !== 'string') return null;
    const stripped = rawUrl.replace(/[\u0000-\u001F\u007F]+/g, '').trim();
    if (!stripped || /\s/.test(stripped)) return null;
    if (stripped.startsWith('/') || stripped.startsWith('//') || stripped.startsWith('/\\')) return null;

    const hasExplicitHttp = /^https?:\/\//i.test(stripped);
    const hasOtherScheme = !hasExplicitHttp && /^([a-zA-Z][a-zA-Z0-9+.-]*):/.test(stripped);
    if (hasOtherScheme) return null;

    const candidate = hasExplicitHttp ? stripped : `https://${stripped}`;
    try {
        const parsed = new URL(candidate);
        if (
            (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') ||
            parsed.username ||
            parsed.password ||
            !parsed.hostname ||
            !parsed.hostname.includes('.')
        ) {
            return null;
        }
        return parsed.toString();
    } catch {
        return null;
    }
}

export function getFileExtensionLabel(url?: string | null): string {
    if (!url || typeof url !== 'string') return '';
    const clean = url.split(/[?#]/)[0].trim();
    const lastSegment = clean.split('/').pop() || '';
    const dotIdx = lastSegment.lastIndexOf('.');
    if (dotIdx <= 0 || dotIdx === lastSegment.length - 1) return '';
    return lastSegment.slice(dotIdx + 1).toUpperCase();
}

export function isInlinePdfUrl(url?: string | null): boolean {
    if (!url || typeof url !== 'string') return false;
    const trimmed = url.trim().toLowerCase();
    if (trimmed.startsWith('data:application/pdf')) return true;
    const clean = trimmed.split(/[?#]/)[0];
    return clean.endsWith('.pdf');
}

export function isInlineImageUrl(url?: string | null): boolean {
    if (!url || typeof url !== 'string') return false;
    const trimmed = url.trim().toLowerCase();
    if (trimmed.startsWith('data:image/') && !trimmed.startsWith('data:image/svg')) return true;
    const clean = trimmed.split(/[?#]/)[0];
    return /\.(png|jpe?g|webp|gif|bmp)$/.test(clean);
}
