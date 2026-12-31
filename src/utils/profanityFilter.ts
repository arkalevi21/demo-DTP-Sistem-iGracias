const BANNED_TERMS = new Set<string>([
    'anjing', 'anjir', 'anjay', 'anjrit', 'anjrot', 'babi', 'bangsat', 'bgst',
    'bajingan', 'keparat', 'kampret', 'brengsek', 'bedebah', 'bejad', 'biadab',
    'goblok', 'goblog', 'tolol', 'bego', 'begok', 'idiot', 'dungu', 'oon', 'bloon',
    'kontol', 'kntl', 'memek', 'mmk', 'pepek', 'jembut', 'peler', 'itil',
    'ngentot', 'entot', 'ngewe', 'ewe', 'seks', 'porno', 'bokep', 'mesum',
    'pelacur', 'lonte', 'jablay', 'psk', 'perek', 'sundal', 'lacur',
    'pantek', 'pukimak', 'kimak', 'puki', 'tai', 'taik', 'berak', 'silit',
    'bacot', 'bcot', 'cocot', 'nyocot', 'congor', 'setan', 'iblis', 'laknat',
    'mampus', 'modar', 'koit', 'geblek', 'sarap', 'sinting', 'edan', 'gila',
    'pecun', 'bispak', 'bencong', 'banci', 'homo', 'lesbi',

    'jancok', 'jancuk', 'dancok', 'dancuk', 'cuk', 'cok', 'coeg', 'cangkem',
    'cangkeman', 'matamu', 'ndasmu', 'raimu', 'untumu', 'lambemu', 'kirik',
    'asu', 'celeng', 'wedhus', 'wedus', 'gateli', 'gatel', 'juancok',
    'kerek', 'bento', 'pekok', 'pekoq', 'koplak', 'suog', 'diamput',
    'diancok', 'mbokne', 'makmu', 'bapakmu', 'picek', 'budeg', 'congek',
    'mbajing', 'kenthir', 'kentir', 'kemaki', 'kemayu', 'nggateli', 'telek',

    'fuck', 'fucking', 'fucker', 'fck', 'shit', 'shitty', 'bullshit', 'bitch',
    'bitches', 'asshole', 'bastard', 'dick', 'cock', 'pussy', 'cunt', 'whore',
    'slut', 'slutty', 'motherfucker', 'mf', 'wtf', 'stfu', 'dumbass', 'jackass',
    'retard', 'retarded', 'nigger', 'nigga', 'faggot', 'porn', 'nsfw', 'nude',
    'nudes', 'boobs', 'tits', 'penis', 'vagina', 'horny', 'cum', 'jizz',
]);

const LEET_MAP: Record<string, string> = {
    '4': 'a',
    '@': 'a',
    '3': 'e',
    '1': 'i',
    '!': 'i',
    '0': 'o',
    '$': 's',
    '5': 's',
    '7': 't',
    '+': 't',
};

function buildVariants(text: string): string[] {
    const lower = text.toLowerCase();
    const leet = lower.replace(/[4@31!0$57+]/g, (ch) => LEET_MAP[ch] ?? ch);
    const collapsedDots = leet.replace(/(?<=\b[a-z])[.\-_*]+(?=[a-z]\b)/g, '');
    const joinedSingleLetters = collapsedDots.replace(
        /\b(?:[a-z]\s+){2,}[a-z]\b/g,
        (match) => match.replace(/\s+/g, '')
    );
    return Array.from(new Set([lower, leet, collapsedDots, joinedSingleLetters]));
}

export function containsProfanity(text?: string | null): boolean {
    if (!text || !text.trim()) return false;
    const variants = buildVariants(text);
    for (const variant of variants) {
        const tokens = variant.split(/[^a-z]+/).filter(Boolean);
        for (const token of tokens) {
            if (BANNED_TERMS.has(token)) return true;
            const collapsed = token.replace(/(.)\1+/g, '$1');
            if (BANNED_TERMS.has(collapsed)) return true;
        }
    }
    return false;
}
