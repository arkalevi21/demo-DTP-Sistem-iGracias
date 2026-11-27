/**
 * Tabel: dtp_payroll_pengajar
 * Kolom: id_payroll, pengajar_id, periode_bulan, total_sesi_diajar,
 *        nominal_tarif_dasar, total_honor, status_pembayaran, bukti_transfer_url,
 *        created_at, updated_at, deleted_at
 */
export interface DtpPayrollPengajar {
    id_payroll: string;
    id?: string;
    pengajar_id: string;
    periode_bulan: string; // YYYY-MM
    total_sesi_diajar: number;
    nominal_tarif_dasar: number;
    total_honor: number;
    status_pembayaran: 'pending' | 'dibayar' | 'approved' | string;
    bukti_transfer_url?: string | null;
    nomor_referensi_bank?: string | null;
    tanggal_transfer?: string | null;
    catatan_pembayaran?: string | null;
    status_sanggahan?: 'none' | 'diajukan' | 'disetujui' | 'ditolak' | string;
    catatan_sanggahan?: string | null;
    bukti_sanggahan_url?: string | null;
    tanggapan_admin_sanggahan?: string | null;
    tanggal_sanggahan?: string | null;
    pengajar?: {
        id_user?: string;
        nama_lengkap?: string;
        foto_profil?: string;
        role?: string;
        username?: string;
    };
    created_at?: string;
    updated_at?: string;
    deleted_at?: string | null;
}

export interface PayrollItem {
    id: number | string;
    id_payroll?: string;
    mentor: string;
    mentorId?: string;
    avatar?: string;
    role: string;
    subject?: string;
    sessions: number;
    nominal_tarif_dasar?: number;
    bonus: number;
    honor?: number;
    total?: number;
    total_honor?: number;
    totalHonor?: number;
    bank: string;
    rekening: string;
    status?: 'pending' | 'validated' | 'paid' | 'approved' | 'dibayar' | string;
    paidAt?: string;
    bukti_transfer_url?: string | null;
    nomor_referensi_bank?: string | null;
    tanggal_transfer?: string | null;
    catatan_pembayaran?: string | null;
    status_sanggahan?: 'none' | 'diajukan' | 'disetujui' | 'ditolak' | string;
    catatan_sanggahan?: string | null;
    bukti_sanggahan_url?: string | null;
    tanggapan_admin_sanggahan?: string | null;
    tanggal_sanggahan?: string | null;
    periode_bulan?: string;
}

export interface PayrollSummary {
    totalMentors: number;
    totalSessions: number;
    totalHonor: number;
    totalBonus: number;
    grandTotal: number;
}

export interface PayrollRateConfig {
    industryHourlyRate: number;
    internalHourlyRate: number;
    bonusPerClass?: number;
}
