import React from 'react';
import clsx from 'clsx';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
    variant?: 'primary' | 'secondary' | 'success' | 'warning' | 'danger' | 'info' | 'neutral';
    size?: 'sm' | 'md';
    withDot?: boolean;
}

export const Badge: React.FC<BadgeProps> = ({
    children,
    className,
    variant = 'neutral',
    size = 'md',
    withDot = false,
    ...props
}) => {
    const sizeStyles = {
        sm: 'text-[11px] px-2 py-0.5 gap-1',
        md: 'text-xs px-2.5 py-1 gap-1.5',
    };

    const variantStyles = {
        primary: 'bg-brand-red/10 text-brand-red border border-brand-red/20',
        secondary: 'bg-purple-50 text-purple-700 border border-purple-200',
        success: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
        warning: 'bg-amber-50 text-amber-800 border border-amber-200',
        danger: 'bg-red-50 text-red-700 border border-red-200',
        info: 'bg-blue-50 text-blue-700 border border-blue-200',
        neutral: 'bg-neutral-100 text-neutral-700 border border-neutral-200',
    };

    const dotColors = {
        primary: 'bg-brand-red',
        secondary: 'bg-purple-600',
        success: 'bg-emerald-600',
        warning: 'bg-amber-600',
        danger: 'bg-red-600',
        info: 'bg-blue-600',
        neutral: 'bg-neutral-500',
    };

    return (
        <span
            className={clsx(
                'inline-flex items-center font-medium rounded-full select-none',
                sizeStyles[size],
                variantStyles[variant],
                className
            )}
            {...props}
        >
            {withDot && (
                <span className={clsx('h-1.5 w-1.5 rounded-full shrink-0', dotColors[variant])} />
            )}
            <span>{children}</span>
        </span>
    );
};

