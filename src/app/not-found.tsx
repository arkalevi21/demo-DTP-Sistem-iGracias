import Link from 'next/link';
import { ArrowLeft, Compass } from 'lucide-react';

export default function NotFoundPage() {
    return (
        <div className="min-h-[65vh] w-full flex items-center justify-center p-4 sm:p-6">
            <div className="w-full max-w-md bg-white rounded-2xl border border-neutral-200/90 p-6 sm:p-7 shadow-xs text-center space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-neutral-100 text-neutral-800 flex items-center justify-center mx-auto">
                    <Compass className="w-6 h-6 text-[#D6001C]" />
                </div>

                <div className="space-y-1.5">
                    <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-neutral-400">
                        404 • Halaman Tidak Ditemukan
                    </p>
                    <h2 className="text-lg font-extrabold text-neutral-900 tracking-tight">
                        Alamat Halaman Tidak Tersedia
                    </h2>
                    <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
                        Tautan yang Anda buka tidak ditemukan atau telah dipindahkan.
                    </p>
                </div>

                <div className="pt-2">
                    <Link
                        href="/"
                        className="w-full sm:w-auto h-10 px-5 rounded-xl bg-neutral-900 hover:bg-black text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Kembali ke Dashboard</span>
                    </Link>
                </div>
            </div>
        </div>
    );
}
