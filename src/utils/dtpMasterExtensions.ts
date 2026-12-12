/**
 * Master preset 9 Bidang DTP resmi SMK Telkom Sidoarjo.
 */

export interface DtpBidangPreset {
    code: string;
    name: string;
    description: string;
    target_kompetensi: string;
    defaultQuota: number;
}

export const OFFICIAL_DTP_BIDANG_PRESETS: readonly DtpBidangPreset[] = [
    {
        code: 'NSA-01',
        name: 'Network System Administrator',
        description: 'Administrasi sistem jaringan komputer, server, virtualisasi, dan layanan jaringan.',
        target_kompetensi: 'Mampu mengonfigurasi, mengelola, menguji, dan melakukan troubleshooting jaringan komputer, server, virtualisasi, serta layanan jaringan.',
        defaultQuota: 35,
    },
    {
        code: 'NIE-01',
        name: 'Network Infrastructure Engineer',
        description: 'Perancangan, instalasi, pengujian, dan pemeliharaan infrastruktur jaringan telekomunikasi dan fiber optik.',
        target_kompetensi: 'Mampu merancang, membangun, menginstal, menguji, dan memelihara infrastruktur jaringan telekomunikasi, khususnya fiber optik, sesuai standar industri.',
        defaultQuota: 35,
    },
    {
        code: 'DEV-01',
        name: 'Software Developer',
        description: 'Pengembangan aplikasi berbasis pemrograman, database, dan integrasi API sesuai standar industri.',
        target_kompetensi: 'Mampu merancang, mengembangkan, mengintegrasikan, dan menguji aplikasi berbasis pemrograman dan database untuk menghasilkan solusi digital yang fungsional.',
        defaultQuota: 35,
    },
    {
        code: 'DMS-01',
        name: 'Digital Marketing Specialist',
        description: 'Strategi pemasaran digital, riset pasar, konten kreatif, kampanye digital, dan analisis performa.',
        target_kompetensi: 'Mampu merancang, menjalankan, dan mengevaluasi strategi pemasaran digital melalui riset pasar, pengembangan konten, kampanye, dan analisis performa.',
        defaultQuota: 40,
    },
    {
        code: 'IOT-01',
        name: 'Internet of Things (IoT) Engineer',
        description: 'Perancangan mikrokontroler, sensor, aktuator, dan komunikasi data perangkat pintar IoT.',
        target_kompetensi: 'Mampu merancang, memprogram, dan mengintegrasikan perangkat elektronik, mikrokontroler, sensor, aktuator, serta komunikasi data untuk menghasilkan solusi perangkat pintar.',
        defaultQuota: 35,
    },
    {
        code: 'AIS-01',
        name: 'Artificial Intelligence (AI) Specialist',
        description: 'Pengolahan data, machine learning, dan implementasi model kecerdasan buatan untuk solusi nyata.',
        target_kompetensi: 'Mampu mengolah dan menganalisis data, mengembangkan model machine learning, serta mengimplementasikan teknologi AI untuk menyelesaikan permasalahan nyata.',
        defaultQuota: 35,
    },
    {
        code: 'CLD-01',
        name: 'Cloud Engineer',
        description: 'Perancangan, konfigurasi, deployment, dan pengelolaan infrastruktur layanan cloud computing.',
        target_kompetensi: 'Mampu merancang, mengonfigurasi, mengimplementasikan, dan mengelola infrastruktur serta layanan cloud computing secara efektif dan aman.',
        defaultQuota: 35,
    },
    {
        code: 'VCD-01',
        name: 'Visual Communication Designer',
        description: 'Konsep kreatif, identitas visual, desain grafis, UI/UX, dan media komunikasi visual.',
        target_kompetensi: 'Mampu merancang konsep kreatif, identitas visual, desain grafis, dan media komunikasi yang efektif sesuai kebutuhan pengguna dan industri kreatif.',
        defaultQuota: 35,
    },
    {
        code: 'SEC-01',
        name: 'Cyber Security Specialist',
        description: 'Identifikasi ancaman keamanan digital, analisis kerentanan, pemantauan keamanan, dan mitigasi etis.',
        target_kompetensi: 'Mampu mengidentifikasi ancaman keamanan digital, menganalisis kerentanan, mengimplementasikan sistem pemantauan keamanan, serta melakukan mitigasi ancaman siber secara etis.',
        defaultQuota: 35,
    },
] as const;

export function getDefaultQuotaForBidangName(name?: string): number {
    if (!name) return 25;
    const match = OFFICIAL_DTP_BIDANG_PRESETS.find(
        (p) => p.name.toLowerCase() === name.trim().toLowerCase()
    );
    return match?.defaultQuota ?? 25;
}
