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
    Loader2,
} from 'lucide-react';
import { useSidebar, UserRole } from '@/components/SidebarContext';
import { authService } from '@/services/authService';
import { ApiValidationError } from '@/services/apiClient';
import { FormNotice } from '@/components/ui/Toast';

function LoginFormContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { setUserRole } = useSidebar();

    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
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
                remember: true,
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
                setErrorMessage(err instanceof Error ? err.message : 'Gagal masuk. Periksa koneksi atau kredensial Anda.');
            }
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="flex flex-col lg:flex-row min-h-[100dvh] lg:h-screen w-full lg:overflow-hidden bg-white lg:p-4 xl:p-5">
            {/* Mobile/Tablet Top Brand Accent Bar */}
            <div className="h-1.5 w-full bg-brand-red shrink-0 lg:hidden" />
            {/* LEFT: Vibrant Brand Hero Banner with Cutout Students (Desktop) */}
            <div className="relative hidden lg:flex lg:w-[47%] xl:w-[48%] 2xl:w-[46%] flex-col justify-between p-8 xl:p-11 2xl:p-12 rounded-[24px] xl:rounded-[28px] bg-gradient-to-br from-[#E2001D] via-brand-red to-[#BA0018] text-white overflow-hidden select-none">
                {/* Subtle upper wave backdrop (tidak bertabrakan dengan bingkai putus-putus pada orang-prestasi.png) */}
                <svg
                    aria-hidden="true"
                    viewBox="0 0 600 800"
                    fill="none"
                    preserveAspectRatio="xMidYMid slice"
                    className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.1]"
                >
                    <path d="M-80 115C75 35 215 195 385 118C510 62 585 110 680 65" stroke="white" strokeWidth="1.2" />
                    <path d="M-80 195C95 120 235 275 405 198C525 144 600 185 680 148" stroke="white" strokeWidth="1" />
                </svg>

                {/* Top Display Headline */}
                <div className="relative z-10 max-w-md pt-1">
                    <h2 className="text-[36px] xl:text-[44px] 2xl:text-[50px] font-extrabold tracking-tight leading-[1.06] text-white">
                        Dari Ruang Kelas
                        <br />
                        Menuju Dunia
                        <br />
                        <span className="relative inline-block italic pr-1">
                            Industri.
                            <svg
                                aria-hidden="true"
                                viewBox="0 0 220 18"
                                fill="none"
                                preserveAspectRatio="none"
                                className="absolute left-0 -bottom-2.5 w-full h-3.5 text-[#242426]"
                            >
                                <path
                                    d="M3 12.5C58 4.5 148 2.5 217 8.5"
                                    stroke="currentColor"
                                    strokeWidth="5"
                                    strokeLinecap="round"
                                />
                            </svg>
                        </span>
                    </h2>
                </div>

                {/* Bottom Anchored Student Achievement Cutout (rata tepat di tepi bawah agar lengkung badge menyatu bersih) */}
                <div className="pointer-events-none absolute inset-0 overflow-hidden">
                    <Image
                        src="/orang-prestasi.png"
                        alt="Siswa Berprestasi Digital Talent Program SMK Telkom Sidoarjo"
                        width={1712}
                        height={1748}
                        priority
                        quality={90}
                        sizes="(min-width: 1280px) 600px, 480px"
                        className="absolute bottom-0 left-1/2 w-[min(90%,66vh)] max-w-none h-auto select-none drop-shadow-[0_14px_30px_rgba(0,0,0,0.22)]"
                        style={{ transform: 'translate(-50%, 5.5%)' }}
                    />
                </div>
            </div>

            {/* RIGHT: Open, Card-less Login Column */}
            <div className="flex-1 flex flex-col justify-between px-5 sm:px-10 lg:pl-7 lg:pr-4 xl:pl-9 xl:pr-5 py-5 sm:py-7 lg:py-3 lg:overflow-y-auto bg-white">
                {/* Top Header Bar: Official DTP Brand Lockup (Desktop) */}
                <div className="hidden lg:flex items-center">
                    <Image
                        src="/DTP_Lengkap_Login.svg"
                        alt="Digital Talent Program - SMK Telkom Sidoarjo"
                        width={220}
                        height={117}
                        priority
                        className="h-14 xl:h-[60px] w-auto object-contain object-left"
                    />
                </div>

                {/* Main Open Form Area (No Card Wrapper) */}
                <div className="w-full max-w-[400px] mx-auto my-auto py-4 sm:py-6 lg:py-8">
                    {/* Mobile/Tablet Centered Brand Logo (dekat dengan judul form agar menyatu) */}
                    <div className="flex justify-center mb-5 lg:hidden">
                        <Image
                            src="/DTP_Lengkap_Login.svg"
                            alt="Digital Talent Program - SMK Telkom Sidoarjo"
                            width={220}
                            height={117}
                            priority
                            className="h-14 sm:h-16 w-auto object-contain"
                        />
                    </div>

                    {/* Title */}
                    <div className="mb-6 sm:mb-7 text-center lg:text-left">
                        <h1 className="text-2xl sm:text-[30px] font-extrabold text-neutral-900 tracking-tight">
                            Selamat Datang!
                        </h1>
                        <p className="text-xs sm:text-sm text-neutral-500 mt-1.5 sm:mt-2 leading-relaxed">
                            Masukkan username dan kata sandi akun DTP Anda.
                        </p>
                    </div>

                    {/* Error Alert Box */}
                    {errorMessage && (
                        <FormNotice
                            variant="error"
                            onClose={() => setErrorMessage(null)}
                            className="mb-6"
                        >
                            {errorMessage}
                        </FormNotice>
                    )}

                    {/* Info Banner (non-error helper messages such as Forgot Password) */}
                    {infoMessage && (
                        <FormNotice
                            variant="info"
                            onClose={() => setInfoMessage(null)}
                            className="mb-6"
                        >
                            {infoMessage}
                        </FormNotice>
                    )}

                    {/* Login Form */}
                    <form onSubmit={handleSubmit} noValidate className="space-y-4">
                        {/* Username Input */}
                        <div className="space-y-1.5">
                            <label
                                htmlFor="username"
                                className="block text-xs font-semibold text-neutral-600 pl-4"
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
                                    placeholder="Masukkan username"
                                    value={username}
                                    onChange={(e) => {
                                        setUsername(e.target.value);
                                        if (customErrorMessage) setCustomErrorMessage(null);
                                        if (infoMessage) setInfoMessage(null);
                                        if (fieldErrors.username) {
                                            setFieldErrors((prev) => ({ ...prev, username: null }));
                                        }
                                    }}
                                    className={`w-full h-12 rounded-full border pl-11 pr-4 text-sm sm:text-[15px] text-neutral-900 outline-none transition-all placeholder:text-neutral-400 disabled:bg-neutral-50 disabled:text-neutral-500 ${
                                        fieldErrors.username
                                            ? 'border-red-400 bg-red-50/40 focus:bg-white focus:border-red-600 focus:ring-2 focus:ring-red-600/20'
                                            : 'border-neutral-200/80 bg-neutral-100/90 focus:bg-white focus:border-red-600 focus:ring-2 focus:ring-red-600/20'
                                    }`}
                                />
                            </div>
                            {fieldErrors.username && (
                                <p id="username-error" className="text-xs text-red-600 font-medium pl-4 pt-0.5">
                                    {fieldErrors.username}
                                </p>
                            )}
                        </div>

                        {/* Password Input */}
                        <div className="space-y-1.5">
                            <label
                                htmlFor="password"
                                className="block text-xs font-semibold text-neutral-600 pl-4"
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
                                    placeholder="Masukkan kata sandi"
                                    value={password}
                                    onChange={(e) => {
                                        setPassword(e.target.value);
                                        if (customErrorMessage) setCustomErrorMessage(null);
                                        if (infoMessage) setInfoMessage(null);
                                        if (fieldErrors.password) {
                                            setFieldErrors((prev) => ({ ...prev, password: null }));
                                        }
                                    }}
                                    className={`w-full h-12 rounded-full border pl-11 pr-12 text-sm sm:text-[15px] text-neutral-900 outline-none transition-all placeholder:text-neutral-400 disabled:bg-neutral-50 disabled:text-neutral-500 ${
                                        fieldErrors.password
                                            ? 'border-red-400 bg-red-50/40 focus:bg-white focus:border-red-600 focus:ring-2 focus:ring-red-600/20'
                                            : 'border-neutral-200/80 bg-neutral-100/90 focus:bg-white focus:border-red-600 focus:ring-2 focus:ring-red-600/20'
                                    }`}
                                />
                                <button
                                    type="button"
                                    disabled={isLoading}
                                    onClick={() => setShowPassword(!showPassword)}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 p-2.5 text-neutral-400 hover:text-neutral-700 cursor-pointer disabled:opacity-50"
                                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                                >
                                    {showPassword ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
                                </button>
                            </div>
                            {fieldErrors.password && (
                                <p id="password-error" className="text-xs text-red-600 font-medium pl-4 pt-0.5">
                                    {fieldErrors.password}
                                </p>
                            )}
                        </div>

                        {/* Forgot password */}
                        <div className="flex items-center justify-end pt-0.5 text-sm">
                            <button
                                type="button"
                                disabled={isLoading}
                                onClick={() => {
                                    setErrorMessage(null);
                                    setInfoMessage('Hubungi Administrator DTP untuk reset kata sandi.');
                                }}
                                className="text-brand-red hover:underline cursor-pointer font-semibold disabled:opacity-50"
                            >
                                Lupa sandi?
                            </button>
                        </div>

                        {/* Submit Button */}
                        <button
                            type="submit"
                            disabled={isLoading}
                            className="w-full h-12 mt-2 bg-brand-red hover:bg-brand-dark active:bg-red-800 text-white font-semibold rounded-full text-sm sm:text-[15px] transition-all flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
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

                {/* Minimal Open Footer with Top Rule */}
                <div
                    suppressHydrationWarning
                    className="pt-4 border-t border-neutral-200/80 flex flex-col sm:flex-row items-center sm:justify-between gap-1 sm:gap-2 text-center sm:text-left text-xs text-neutral-400"
                >
                    <span>&copy; {currentYear} SMK Telkom Sidoarjo</span>
                    <span>Digital Talent Program (DTP)</span>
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
