'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { AlertCircle, Home, RotateCcw } from 'lucide-react';
import { sanitizeLaravelErrorMessage } from '@/utils/laravelErrorHandler';

export default function GlobalSegmentError({
    error,
    reset,
}: {
    error: Error & { digest?: string };
    reset: () => void;
}) {
    useEffect(() => {
        console.error('Unhandled page error:', error);
    }, [error]);

    const safeMessage = error?.message ? sanitizeLaravelErrorMessage(error.message) : '';

    return (
        <div className="min-h-[65vh] w-full flex items-center justify-center p-4 sm:p-6">
            <div className="w-full max-w-md bg-white rounded-2xl border border-neutral-200/90 p-6 sm:p-7 shadow-xs text-center space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-neutral-100 text-[#D6001C] flex items-center justify-center mx-auto">
                    <AlertCircle className="w-6 h-6" />
                </div>

                <div className="space-y-1.5">
                    <h2 className="text-lg font-extrabold text-neutral-900 tracking-tight">
                        Terjadi Kendala Saat Memuat Halaman
                    </h2>
                    <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
                        Koneksi ke server atau pemrosesan data mengalami gangguan sementara. Data Anda tetap aman.
                    </p>
                </div>

                {safeMessage && (
                    <div className="p-2.5 rounded-xl bg-neutral-50 border border-neutral-200/80 text-[11px] font-mono text-neutral-600 break-words">
                        {safeMessage}
                    </div>
                )}

                <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-2">
                    <button
                        type="button"
                        onClick={() => reset()}
                        className="w-full sm:flex-1 h-10 px-4 rounded-xl bg-[#D6001C] hover:bg-[#B50018] active:scale-[0.99] text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
                    >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Coba Muat Ulang</span>
                    </button>
                    <Link
                        href="/"
                        className="w-full sm:flex-1 h-10 px-4 rounded-xl bg-white border border-neutral-300 hover:bg-neutral-50 text-neutral-800 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                    >
                        <Home className="w-3.5 h-3.5" />
                        <span>Ke Beranda</span>
                    </Link>
                </div>
            </div>
        </div>
    );
}
