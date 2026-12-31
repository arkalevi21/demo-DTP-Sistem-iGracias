'use client';

import React, { useEffect, useId } from 'react';
import clsx from 'clsx';
import { X } from 'lucide-react';

export interface ModalProps {
    isOpen: boolean;
    onClose: () => void;
    title: string;
    description?: string;
    children: React.ReactNode;
    footer?: React.ReactNode;
    size?: 'sm' | 'md' | 'lg' | 'xl';
}

export const Modal: React.FC<ModalProps> = ({
    isOpen,
    onClose,
    title,
    description,
    children,
    footer,
    size = 'md',
}) => {
    const titleId = useId();
    const descId = useId();

    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                onClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose]);

    if (!isOpen) return null;

    const sizeStyles = {
        sm: 'max-w-md',
        md: 'max-w-lg',
        lg: 'max-w-2xl',
        xl: 'max-w-4xl',
    };

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto overflow-x-hidden"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={description ? descId : undefined}
        >
            <div
                className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity duration-200"
                onClick={onClose}
                aria-hidden="true"
            />

            <div
                className={clsx(
                    'relative w-full rounded-2xl bg-white shadow-2xl border border-neutral-200 z-10 overflow-hidden',
                    'animate-in fade-in zoom-in-95 duration-150',
                    sizeStyles[size]
                )}
            >
                <div className="flex items-start justify-between border-b border-neutral-100 p-4 sm:p-6 bg-neutral-50/50">
                    <div className="min-w-0 pr-2">
                        <h3 id={titleId} className="text-base sm:text-lg font-bold text-neutral-900">{title}</h3>
                        {description && (
                            <p id={descId} className="text-xs text-neutral-500 mt-0.5">{description}</p>
                        )}
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6001C]/40"
                        aria-label="Tutup dialog"
                    >
                        <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                </div>

                <div className="p-4 sm:p-6 max-h-[calc(80vh-130px)] overflow-y-auto overflow-x-hidden touch-pan-y overscroll-contain">
                    {children}
                </div>

                {footer && (
                    <div className="border-t border-neutral-100 bg-neutral-50/50 px-5 py-4 sm:px-6 flex items-center justify-end gap-3">
                        {footer}
                    </div>
                )}
            </div>
        </div>
    );
};

