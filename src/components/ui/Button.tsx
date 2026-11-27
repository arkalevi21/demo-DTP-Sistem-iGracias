'use client';

import React from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { Loader2 } from 'lucide-react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
    size?: 'xs' | 'sm' | 'md' | 'lg';
    isLoading?: boolean;
    leftIcon?: React.ReactNode;
    rightIcon?: React.ReactNode;
    href?: string;
    target?: string;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
    (
        {
            children,
            className,
            variant = 'primary',
            size = 'md',
            isLoading = false,
            leftIcon,
            rightIcon,
            disabled,
            href,
            target,
            ...props
        },
        ref
    ) => {
        const baseStyles =
            'inline-flex items-center justify-center font-medium rounded-lg transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer select-none active:scale-[0.98]';

        const sizeStyles = {
            xs: 'text-[11px] px-2.5 h-7 gap-1',
            sm: 'text-xs px-3 h-8 gap-1.5',
            md: 'text-xs sm:text-sm px-3.5 h-9 gap-2',
            lg: 'text-sm sm:text-base px-4 h-10 gap-2.5',
        };

        const variantStyles = {
            primary:
                'bg-brand-red text-white hover:bg-brand-dark focus-visible:ring-brand-red shadow-2xs hover:shadow-xs border border-transparent',
            secondary:
                'bg-neutral-100 text-neutral-800 hover:bg-neutral-200/80 focus-visible:ring-neutral-400 border border-transparent',
            outline:
                'border border-neutral-200/90 bg-white text-neutral-700 hover:bg-neutral-50 hover:border-neutral-300 focus-visible:ring-neutral-400 shadow-2xs',
            ghost:
                'text-neutral-600 hover:bg-neutral-100/80 hover:text-neutral-900 focus-visible:ring-neutral-400 border border-transparent',
            danger:
                'bg-red-600 text-white hover:bg-red-700 focus-visible:ring-red-600 shadow-2xs border border-transparent',
        };

        const combinedClass = clsx(
            baseStyles,
            sizeStyles[size],
            variantStyles[variant],
            className
        );

        const content = (
            <>
                {isLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                ) : (
                    leftIcon && <span className="shrink-0 flex items-center justify-center">{leftIcon}</span>
                )}
                {children && <span className="truncate">{children}</span>}
                {!isLoading && rightIcon && (
                    <span className="shrink-0 flex items-center justify-center">{rightIcon}</span>
                )}
            </>
        );

        if (href) {
            return (
                <Link href={href} target={target} className={combinedClass}>
                    {content}
                </Link>
            );
        }

        return (
            <button
                ref={ref}
                disabled={disabled || isLoading}
                className={combinedClass}
                {...props}
            >
                {content}
            </button>
        );
    }
);

Button.displayName = 'Button';
