'use client';

import { useState, Suspense } from 'react';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import {
    Eye,
    EyeOff,
    Lock,
    User,
    ArrowRight,
    AlertCircle,
    Info,
    Loader2,
    X,
} from 'lucide-react';
import { useSidebar, UserRole } from '@/components/SidebarContext';
import { authService } from '@/services/authService';
import { ApiValidationError } from '@/services/apiClient';
import { getCurrentSemesterLabel } from '@/utils/dateHelpers';

function LoginFormContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { setUserRole } = useSidebar();

    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [rememberMe, setRememberMe] = useState(true);
    const [dismissedSessionExpired, setDismissedSessionExpired] = useState(false);
    const [customErrorMessage, setCustomErrorMessage] = useState<string | null>(null);
    const [infoMessage, setInfoMessage] = useState<string | null>(null);
    const [fieldErrors, setFieldErrors] = useState<{ username?: string | null; password?: string | null }>({});

    const redirectParam = searchParams.get('redirect');
    const safeRedirect =
        redirectParam && redirectParam.startsWith('/') && !redirectParam.startsWith('//') && !redirectParam.startsWith('/login')
            ? redirectParam
            : '/';

    const isSessionExpired = searchParams.get('error') === 'session_expired' && !dismissedSessionExpired;
    const errorMessage = customErrorMessage ?? (isSessionExpired ? 'Sesi Anda telah habis, silakan login kembali' : null);

    const setErrorMessage = (msg: string | null) => {
        if (msg === null) {
            setDismissedSessionExpired(true);
        }
        setCustomErrorMessage(msg);
    };

    const currentYear = new Date().getFullYear();
    const academicYearLabel = getCurrentSemesterLabel().replace(/^Semester\s+(Ganjil|Genap)\s+/i, 'T.A. ');

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const u = username.trim();
        const p = password;

        setInfoMessage(null);
        setErrorMessage(null);
        setFieldErrors({});

        // AF1.1 (Form Kosong)
        if (!u || !p) {
            setFieldErrors({
                username: !u ? 'Username wajib diisi' : null,
                password: !p ? 'Kata sandi wajib diisi' : null,
            });
            setErrorMessage('Username dan Password wajib diisi');
            return;
        }

        setIsLoading(true);

        try {
            const res = await authService.login({
                username: u,
                password: p,
                remember: rememberMe,
            });

            if (res.user?.role) {
                setUserRole(res.user.role as UserRole);
            }

            router.push(safeRedirect);
        } catch (err) {
            if (err instanceof ApiValidationError) {
                setErrorMessage(err.message || 'Username atau kata sandi salah');
                if (err.errors) {
                    setFieldErrors({
                        username: err.errors.username?.[0] || null,
                        password: err.errors.password?.[0] || null,
                    });
                }
            } else {
                setErrorMessage(err instanceof Error ? err.message : 'Gagal masuk. Periksa koneksi internet atau username dan kata sandi Anda.');
            }
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="flex min-h-[100dvh] lg:h-screen w-full lg:overflow-hidden bg-white">
            {/* LEFT: School Hero & Visual Branding Banner (Desktop) */}
            <div className="relative hidden lg:flex lg:w-[60%] xl:w-[62%] 2xl:w-[64%] flex-col justify-between p-10 bg-neutral-950 text-white overflow-hidden select-none">
                <div className="absolute inset-0 z-0 overflow-hidden">
                    <Image
                        src="/image.png"
                        alt="Gedung Kampus SMK Telkom Sidoarjo"
                        fill
                        priority
                        sizes="(min-width: 1536px) 64vw, (min-width: 1280px) 62vw, (min-width: 1024px) 60vw, 100vw"
                        className="object-cover object-center scale-[1.16] -translate-y-[7%]"
                    />
                    {/* Top soft vignette behind school identity */}
                    <div className="absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-black/60 via-black/20 to-transparent" />
                    {/* Bottom multi-stop editorial scrim keeping campus facade clear & bright */}
                    <div className="absolute inset-x-0 bottom-0 h-[62%] bg-gradient-to-t from-black via-black/80 via-45% to-transparent" />
                    {/* Subtle Telkom crimson brand accent */}
                    <div className="absolute inset-0 bg-gradient-to-tr from-brand-red/30 via-transparent to-transparent" />
                </div>

                {/* Top: Logo & Identity */}
                <div className="relative z-10 flex items-center gap-3.5">
                    <div className="relative h-11 w-11 shrink-0">
                        <Image
                            src="/logo-telkom.png"
                            alt="Logo SMK Telkom Sidoarjo"
                            fill
                            priority
                            sizes="44px"
                            className="object-contain drop-shadow-[0_2px_10px_rgba(0,0,0,0.55)]"
                        />
                    </div>
                    <div>
                        <h2 className="text-base font-bold tracking-tight text-white leading-tight [text-shadow:0_1px_6px_rgba(0,0,0,0.45)]">
                            SMK Telkom Sidoarjo
                        </h2>
                        <p className="text-xs text-neutral-100 font-medium [text-shadow:0_1px_6px_rgba(0,0,0,0.45)]">
                            Digital Talent Program (DTP)
                        </p>
                    </div>
                </div>

                {/* Bottom Editorial Hero Copy (No Card, Scrim-Backed) */}
                <div className="relative z-10 mt-auto mb-7 max-w-2xl space-y-3.5">
                    <div className="flex items-center gap-3">
                        <span className="text-xs font-bold uppercase tracking-[0.14em] text-red-300">
                            Portal DTP &amp; Kelas Industri
                        </span>
                    </div>

                    <h1 className="text-3xl xl:text-[36px] 2xl:text-[40px] font-extrabold tracking-tight text-white leading-[1.14] [text-shadow:0_2px_16px_rgba(0,0,0,0.35)]">
                        Pembelajaran Praktik Vokasi Terhubung dengan Industri
                    </h1>

                    <p className="text-sm xl:text-[15px] text-neutral-200 leading-relaxed max-w-xl">
                        Sistem presensi, materi mingguan, jurnal kelas, dan portofolio siswa SMK Telkom Sidoarjo.
                    </p>
                </div>

                {/* Bottom: Institutional Footer */}
                <div className="relative z-10 pt-4 border-t border-white/20 flex items-center justify-between text-xs text-neutral-300">
                    <p className="text-xs">iGracias &copy; SMK Telkom Sidoarjo</p>
                    <span suppressHydrationWarning className="text-xs text-neutral-300 font-medium">
                        {academicYearLabel}
                    </span>
                </div>
            </div>

            {/* RIGHT: Spacious, Balanced Login Form */}
            <div className="flex-1 flex flex-col justify-between px-6 sm:px-10 lg:px-7 xl:px-10 py-5 sm:py-8 lg:overflow-y-auto bg-white">
                <div />

                {/* Main Card Content */}
                <div className="w-full max-w-[420px] mx-auto my-auto py-2 sm:py-6">
                    {/* Brand Logo & Title */}
                    <div className="mb-6 sm:mb-8">
                        <div className="relative h-10 sm:h-12 w-44 sm:w-52 mb-4 sm:mb-5">
                            <Image
                                src="/logo-dtp.png"
                                alt="SMK Telkom Sidoarjo"
                                fill
                                priority
                                sizes="(max-width: 640px) 176px, 208px"
                                className="object-contain object-left"
                            />
                        </div>
                        <h1 className="text-2xl sm:text-3xl font-extrabold text-neutral-900 tracking-tight">
                            Masuk ke Akun
                        </h1>
                        <p className="text-xs sm:text-sm text-neutral-500 mt-1.5 leading-relaxed">
                            Masuk menggunakan akun iGracias atau akun DTP Anda.
                        </p>
                    </div>

                    {/* Error Alert Box */}
                    {errorMessage && (
                        <div
                            role="alert"
                            className="mb-6 p-4 rounded-xl border border-red-200 bg-red-50/80 text-sm text-red-900 animate-in fade-in duration-150"
                        >
                            <div className="flex items-start gap-3">
                                <AlertCircle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
                                <div className="flex-1">
                                    <p className="font-semibold text-xs sm:text-sm leading-snug">{errorMessage}</p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setErrorMessage(null)}
                                    className="text-red-400 hover:text-red-700 shrink-0 p-0.5 cursor-pointer"
                                    aria-label="Tutup pesan error"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Info Banner (non-error helper messages such as Forgot Password) */}
                    {infoMessage && (
                        <div
                            role="status"
                            className="mb-6 p-4 rounded-xl border border-blue-200 bg-blue-50/80 text-sm text-blue-900 animate-in fade-in duration-150"
                        >
                            <div className="flex items-start gap-3">
                                <Info className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
                                <div className="flex-1">
                                    <p className="font-medium text-xs sm:text-sm leading-snug">{infoMessage}</p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setInfoMessage(null)}
                                    className="text-blue-400 hover:text-blue-700 shrink-0 p-0.5 cursor-pointer"
                                    aria-label="Tutup pesan informasi"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Login Form */}
                    <form onSubmit={handleSubmit} noValidate className="space-y-5">
                        {/* Username Input */}
                        <div className="space-y-2">
                            <label
                                htmlFor="username"
                                className="block text-sm font-semibold text-neutral-700"
                            >
                                Username
                            </label>
                            <div className="relative">
                                <User
                                    className={`absolute left-4 top-1/2 -translate-y-1/2 h-[18px] w-[18px] pointer-events-none transition-colors ${
                                        fieldErrors.username ? 'text-red-500' : 'text-neutral-400'
                                    }`}
                                />
                                <input
                                    id="username"
                                    name="username"
                                    type="text"
                                    autoComplete="username"
                                    disabled={isLoading}
                                    aria-invalid={Boolean(fieldErrors.username)}
                                    aria-describedby={fieldErrors.username ? 'username-error' : undefined}
                                    placeholder="Masukkan username DTP Anda"
                                    value={username}
                                    onChange={(e) => {
                                        setUsername(e.target.value);
                                        if (customErrorMessage) setCustomErrorMessage(null);
                                        if (infoMessage) setInfoMessage(null);
                                        if (fieldErrors.username) {
                                            setFieldErrors((prev) => ({ ...prev, username: null }));
                                        }
                                    }}
                                    className={`w-full h-12 rounded-xl border pl-11 pr-4 text-sm sm:text-[15px] text-neutral-900 outline-none transition-all placeholder:text-neutral-400 disabled:bg-neutral-50 disabled:text-neutral-500 ${
                                        fieldErrors.username
                                            ? 'border-red-400 bg-red-50/20 focus:border-red-600 focus:ring-1 focus:ring-red-600'
                                            : 'border-neutral-300 bg-white focus:border-red-600 focus:ring-1 focus:ring-red-600'
                                    }`}
                                />
                            </div>
                            {fieldErrors.username && (
                                <p id="username-error" className="text-xs text-red-600 font-medium pt-0.5">
                                    {fieldErrors.username}
                                </p>
                            )}
                        </div>

                        {/* Password Input */}
                        <div className="space-y-2">
                            <label
                                htmlFor="password"
                                className="block text-sm font-semibold text-neutral-700"
                            >
                                Kata Sandi
                            </label>
                            <div className="relative">
                                <Lock
                                    className={`absolute left-4 top-1/2 -translate-y-1/2 h-[18px] w-[18px] pointer-events-none transition-colors ${
                                        fieldErrors.password ? 'text-red-500' : 'text-neutral-400'
                                    }`}
                                />
                                <input
                                    id="password"
                                    name="password"
                                    type={showPassword ? 'text' : 'password'}
                                    autoComplete="current-password"
                                    disabled={isLoading}
                                    aria-invalid={Boolean(fieldErrors.password)}
                                    aria-describedby={fieldErrors.password ? 'password-error' : undefined}
                                    placeholder="Masukkan kata sandi Anda"
                                    value={password}
                                    onChange={(e) => {
                                        setPassword(e.target.value);
                                        if (customErrorMessage) setCustomErrorMessage(null);
                                        if (infoMessage) setInfoMessage(null);
                                        if (fieldErrors.password) {
                                            setFieldErrors((prev) => ({ ...prev, password: null }));
                                        }
                                    }}
                                    className={`w-full h-12 rounded-xl border pl-11 pr-11 text-sm sm:text-[15px] text-neutral-900 outline-none transition-all placeholder:text-neutral-400 disabled:bg-neutral-50 disabled:text-neutral-500 ${
                                        fieldErrors.password
                                            ? 'border-red-400 bg-red-50/20 focus:border-red-600 focus:ring-1 focus:ring-red-600'
                                            : 'border-neutral-300 bg-white focus:border-red-600 focus:ring-1 focus:ring-red-600'
                                    }`}
                                />
                                <button
                                    type="button"
                                    disabled={isLoading}
                                    onClick={() => setShowPassword(!showPassword)}
                                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 cursor-pointer disabled:opacity-50"
                                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                                >
                                    {showPassword ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
                                </button>
                            </div>
                            {fieldErrors.password && (
                                <p id="password-error" className="text-xs text-red-600 font-medium pt-0.5">
                                    {fieldErrors.password}
                                </p>
                            )}
                        </div>

                        {/* Remember me & forgot password */}
                        <div className="flex items-center justify-between pt-1 text-sm">
                            <label className="flex items-center gap-2 cursor-pointer text-neutral-600 select-none">
                                <input
                                    type="checkbox"
                                    disabled={isLoading}
                                    checked={rememberMe}
                                    onChange={(e) => setRememberMe(e.target.checked)}
                                    className="w-4 h-4 rounded border-neutral-300 text-red-600 focus:ring-red-500 cursor-pointer"
                                />
                                <span>Ingat saya</span>
                            </label>
                            <button
                                type="button"
                                disabled={isLoading}
                                onClick={() => {
                                    setErrorMessage(null);
                                    setInfoMessage('Silakan hubungi Administrator DTP SMK Telkom Sidoarjo untuk mereset kata sandi Anda.');
                                }}
                                className="text-red-600 hover:underline cursor-pointer font-medium disabled:opacity-50"
                            >
                                Lupa sandi?
                            </button>
                        </div>

                        {/* Submit Button */}
                        <button
                            type="submit"
                            disabled={isLoading}
                            className="w-full h-12 mt-3 bg-brand-red hover:bg-brand-dark active:bg-red-800 text-white font-semibold rounded-xl text-sm sm:text-[15px] transition-all flex items-center justify-center gap-2 shadow-xs disabled:opacity-60 cursor-pointer"
                        >
                            {isLoading ? (
                                <>
                                    <Loader2 className="h-[18px] w-[18px] animate-spin" />
                                    <span>Memproses...</span>
                                </>
                            ) : (
                                <>
                                    <span>Masuk ke Akun</span>
                                    <ArrowRight className="h-[18px] w-[18px]" />
                                </>
                            )}
                        </button>
                    </form>
                </div>

                {/* Minimal Footer */}
                <div suppressHydrationWarning className="text-center text-xs text-neutral-400 py-2">
                    &copy; {currentYear} SMK Telkom Sidoarjo &bull; All Rights Reserved
                </div>
            </div>
        </div>
    );
}

export default function LoginPage() {
    return (
        <Suspense fallback={<div className="min-h-screen w-full bg-white" />}>
            <LoginFormContent />
        </Suspense>
    );
}
