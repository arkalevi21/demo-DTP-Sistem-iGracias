import React from 'react';
import clsx from 'clsx';
import {
    AlertCircle,
    AlertTriangle,
    CheckCircle2,
    Info,
    X,
} from 'lucide-react';

export type NoticeVariant = 'success' | 'error' | 'warning' | 'info';

const VARIANT_META: Record<
    NoticeVariant,
    {
        accentBorder: string;
        iconColor: string;
        Icon: typeof CheckCircle2;
        role: 'alert' | 'status';
    }
> = {
    success: {
        accentBorder: 'border-l-emerald-600',
        iconColor: 'text-emerald-600',
        Icon: CheckCircle2,
        role: 'status',
    },
    error: {
        accentBorder: 'border-l-[#D6001C]',
        iconColor: 'text-[#D6001C]',
        Icon: AlertCircle,
        role: 'alert',
    },
    warning: {
        accentBorder: 'border-l-amber-500',
        iconColor: 'text-amber-600',
        Icon: AlertTriangle,
        role: 'alert',
    },
    info: {
        accentBorder: 'border-l-blue-600',
        iconColor: 'text-blue-600',
        Icon: Info,
        role: 'status',
    },
};

export interface ToastProps {
    message?: string | null;
    variant?: NoticeVariant;
    onClose?: () => void;
    className?: string;
}

/**
 * Popup notifikasi mengambang (toast) dengan permukaan putih bersih dan aksen garis kiri berwarna.
 */
export const Toast: React.FC<ToastProps> = ({
    message,
    variant = 'success',
    onClose,
    className,
}) => {
    if (!message) return null;
    const meta = VARIANT_META[variant];
    const Icon = meta.Icon;

    return (
        <div
            role={meta.role}
            aria-live={variant === 'error' ? 'assertive' : 'polite'}
            className={clsx(
                'fixed bottom-22 left-3.5 right-3.5 sm:left-auto sm:right-6 md:bottom-6 sm:max-w-sm z-50 flex items-center gap-2.5 px-3.5 py-3 rounded-lg bg-white text-neutral-900 border border-neutral-200 border-l-4 shadow-[0_12px_28px_-8px_rgba(15,23,42,0.18)] text-xs font-medium animate-in fade-in slide-in-from-bottom-2 duration-200',
                meta.accentBorder,
                className
            )}
        >
            <Icon className={clsx('h-4 w-4 shrink-0', meta.iconColor)} aria-hidden="true" />
            <span className="flex-1 leading-snug">{message}</span>
            {onClose && (
                <button
                    type="button"
                    onClick={onClose}
                    className="p-0.5 rounded text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 transition-colors cursor-pointer shrink-0"
                    aria-label="Tutup notifikasi"
                >
                    <X className="h-3.5 w-3.5" />
                </button>
            )}
        </div>
    );
};

export interface FormNoticeProps {
    variant?: NoticeVariant;
    title?: string;
    children: React.ReactNode;
    onClose?: () => void;
    action?: React.ReactNode;
    className?: string;
}

/**
 * Kotak pemberitahuan / validasi form bergaya editorial putih dengan garis aksen kiri berwarna.
 */
export const FormNotice: React.FC<FormNoticeProps> = ({
    variant = 'error',
    title,
    children,
    onClose,
    action,
    className,
}) => {
    const meta = VARIANT_META[variant];
    const Icon = meta.Icon;

    return (
        <div
            role={meta.role}
            className={clsx(
                'flex items-start justify-between gap-2.5 px-3.5 py-2.5 rounded-lg bg-white border border-neutral-200 border-l-4 text-xs text-neutral-800 shadow-2xs animate-in fade-in duration-150',
                meta.accentBorder,
                className
            )}
        >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <Icon className={clsx('h-4 w-4 shrink-0 mt-0.5', meta.iconColor)} aria-hidden="true" />
                <div className="min-w-0 flex-1 leading-relaxed">
                    {title && <p className="font-bold text-neutral-900 mb-0.5">{title}</p>}
                    <div className={clsx(variant === 'error' ? 'font-medium text-neutral-900' : 'text-neutral-700')}>
                        {children}
                    </div>
                </div>
            </div>
            {(action || onClose) && (
                <div className="flex items-center gap-2 shrink-0">
                    {action}
                    {onClose && (
                        <button
                            type="button"
                            onClick={onClose}
                            className="p-0.5 rounded text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 transition-colors cursor-pointer"
                            aria-label="Tutup pesan"
                        >
                            <X className="h-3.5 w-3.5" />
                        </button>
                    )}
                </div>
            )}
        </div>
    );
};
