import { PayrollItem, PayrollSummary } from '@/types';
import { apiClient, apiFetch, ApiValidationError } from './apiClient';
import { asRecord, extractArray, optStr, RawRecord, str } from '@/utils/apiHelpers';

const EMPTY_PAYROLL_DATA: PayrollItem[] = [];

export const payrollService = {
    /**
     * Laravel: Route::get('/payroll', [PayrollController::class, 'index'])
     * Tabel: dtp_payroll_pengajar
     */
    async getPayrollList(month?: string): Promise<PayrollItem[]> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            try {
                const query = month ? `?periode_bulan=${encodeURIComponent(month)}` : '';
                const res = await apiClient.get<unknown>(`/payroll${query}`);
                const list = extractArray(res);

                const onlyIndustry = list.filter((p) => {
                    const pengajar = asRecord(p.pengajar);
                    const role = optStr(pengajar.role) || optStr(p.role);
                    return !role || role === 'pengajar_industri' || role === 'industry_mentor' || role === 'Mentor Industri';
                });

                return onlyIndustry.map((p) => {
                    const pengajar = asRecord(p.pengajar);
                    const userObj = asRecord(p.user);
                    const bidang = asRecord(p.bidang);
                    const pengajarBidang = asRecord(pengajar.bidang_kompetensi);

                    const tarifDasar = Number(p.nominal_tarif_dasar ?? pengajar.tarif_per_sesi ?? 0);
                    const sessions = Number(p.total_sesi_diajar ?? p.sessions ?? 0);
                    const honor = p.total_honor !== undefined && p.total_honor !== null ? Number(p.total_honor) : sessions * tarifDasar;
                    const bonus = Number(p.bonus ?? 0);
                    const rawId = str(p.id_payroll ?? p.id);

                    return {
                        id: rawId,
                        id_payroll: rawId,
                        mentor: optStr(pengajar.nama_lengkap) || optStr(p.mentor) || optStr(userObj.name) || 'Mentor Pengajar',
                        mentorId: str(p.pengajar_id ?? p.user_id),
                        role: pengajar.role === 'pengajar_industri' ? 'Mentor Industri' : optStr(p.role) || 'Pengajar',
                        subject: optStr(bidang.nama_bidang) || optStr(pengajarBidang.nama_bidang) || optStr(p.subject) || '',
                        sessions,
                        nominal_tarif_dasar: tarifDasar,
                        bonus,
                        honor,
                        total: honor + bonus,
                        total_honor: honor,
                        bank: optStr(p.bank) || 'Bank Transfer',
                        rekening: optStr(p.rekening) || '-',
                        status: (optStr(p.status_pembayaran) || optStr(p.status) || 'pending') as PayrollItem['status'],
                        paidAt: optStr(p.paid_at) || optStr(p.tanggal_transfer) || optStr(p.updated_at),
                        bukti_transfer_url: optStr(p.bukti_transfer_url),
                        nomor_referensi_bank: optStr(p.nomor_referensi_bank) ?? null,
                        tanggal_transfer: optStr(p.tanggal_transfer) ?? null,
                        catatan_pembayaran: optStr(p.catatan_pembayaran) ?? null,
                        status_sanggahan: (optStr(p.status_sanggahan) || 'none') as PayrollItem['status_sanggahan'],
                        catatan_sanggahan: optStr(p.catatan_sanggahan) ?? null,
                        bukti_sanggahan_url: optStr(p.bukti_sanggahan_url) ?? null,
                        tanggapan_admin_sanggahan: optStr(p.tanggapan_admin_sanggahan) ?? null,
                        tanggal_sanggahan: optStr(p.tanggal_sanggahan) ?? null,
                        periode_bulan: optStr(p.periode_bulan),
                    };
                });
            } catch (err) {
                throw err;
            }
        }
        return EMPTY_PAYROLL_DATA;
    },

    /**
     * Laravel: Route::post('/payroll/generate', [PayrollController::class, 'generate'])
     * Payload: periode_bulan (e.g. "2026-03")
     */
    async generatePayroll(periode_bulan: string): Promise<RawRecord | unknown> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            const res = await apiClient.post('/payroll/generate', {
                periode_bulan,
            });
            return res.data || res;
        }
        return { success: true, message: 'Payroll berhasil di-generate' };
    },

    /**
     * Laravel: Route::post('/payroll/{id}/status', [PayrollController::class, 'update'])
     * Valid status backend: 'pending' | 'validated' | 'paid'
     */
    async updateStatus(
        id: number | string,
        status: string,
        file?: File | Blob,
        extras?: {
            nomor_referensi_bank?: string;
            tanggal_transfer?: string;
            catatan_pembayaran?: string;
            hasExistingProof?: boolean;
        }
    ): Promise<RawRecord | unknown> {
        const backendStatus =
            status === 'dibayar' || status === 'paid'
                ? 'paid'
                : status === 'diverifikasi' || status === 'validated'
                ? 'validated'
                : 'pending';

        if (backendStatus === 'paid' && !file && !extras?.hasExistingProof) {
            throw new ApiValidationError(
                'Harap unggah berkas bukti transfer yang sah (JPG, PNG, atau PDF) sebelum menandai pembayaran sebagai Dibayar.',
                { bukti_transfer: ['Bukti transfer wajib diunggah'] },
                422
            );
        }

        if (process.env.NEXT_PUBLIC_API_URL) {
            const formData = new FormData();
            formData.append('status_pembayaran', backendStatus);

            if (file) {
                formData.append('bukti_transfer', file);
            }

            if (extras?.nomor_referensi_bank) {
                formData.append('nomor_referensi_bank', extras.nomor_referensi_bank);
            }
            if (extras?.tanggal_transfer) {
                formData.append('tanggal_transfer', extras.tanggal_transfer);
            }
            if (extras?.catatan_pembayaran) {
                formData.append('catatan_pembayaran', extras.catatan_pembayaran);
            }

            const res = await apiFetch(`/payroll/${id}/status`, {
                method: 'POST',
                body: formData,
            });
            return res.data || res;
        }
        return { success: true };
    },

    /**
     * Pengajar Industri mengajukan sanggahan / koreksi kehadiran sesi
     * Laravel: Route::post('/payroll/{id}/sanggahan', [PayrollController::class, 'ajukanSanggahan'])
     */
    async ajukanSanggahan(id: number | string, catatan_sanggahan: string, bukti_lampiran?: File | null): Promise<RawRecord | unknown> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            if (bukti_lampiran instanceof File) {
                const formData = new FormData();
                formData.append('catatan_sanggahan', catatan_sanggahan);
                formData.append('bukti_lampiran', bukti_lampiran);
                const res = await apiClient.post(`/payroll/${id}/sanggahan`, formData);
                return res.data || res;
            }
            const res = await apiClient.post(`/payroll/${id}/sanggahan`, {
                catatan_sanggahan,
            });
            return res.data || res;
        }
        return { success: true, message: 'Sanggahan berhasil diajukan' };
    },

    /**
     * Admin menanggapi sanggahan pengajar industri
     * Laravel: Route::post('/payroll/{id}/tanggapi-sanggahan', [PayrollController::class, 'tanggapiSanggahan'])
     */
    async tanggapiSanggahan(
        id: number | string,
        payload: {
            status_sanggahan: 'disetujui' | 'ditolak';
            tanggapan_admin_sanggahan?: string;
            penyesuaian_sesi?: number;
        }
    ): Promise<RawRecord | unknown> {
        if (process.env.NEXT_PUBLIC_API_URL) {
            const res = await apiClient.post(`/payroll/${id}/tanggapi-sanggahan`, payload);
            return res.data || res;
        }
        return { success: true, message: 'Sanggahan berhasil ditanggapi' };
    },

    async calculateSummary(items: PayrollItem[], rate = 0): Promise<PayrollSummary> {
        const totalMentors = items.length;
        const totalSessions = items.reduce((acc, curr) => acc + curr.sessions, 0);
        const totalHonor = items.reduce((acc, curr) => acc + (curr.honor || curr.sessions * rate), 0);
        const totalBonus = items.reduce((acc, curr) => acc + (curr.bonus || 0), 0);

        return {
            totalMentors,
            totalSessions,
            totalHonor,
            totalBonus,
            grandTotal: totalHonor + totalBonus,
        };
    }
};
