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
        primary: 'bg-white text-brand-red border border-brand-red/30',
        secondary: 'bg-white text-purple-700 border border-purple-300',
        success: 'bg-white text-emerald-700 border border-emerald-300',
        warning: 'bg-white text-amber-800 border border-amber-300',
        danger: 'bg-white text-red-700 border border-red-300',
        info: 'bg-white text-blue-700 border border-blue-300',
        neutral: 'bg-white text-neutral-700 border border-neutral-300',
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
                'inline-flex items-center font-medium rounded-full select-none whitespace-nowrap shrink-0',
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

