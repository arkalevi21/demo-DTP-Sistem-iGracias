import React from 'react';
import clsx from 'clsx';
import { Loader2 } from 'lucide-react';

export interface LoadingStateProps {
    message?: string;
    description?: string;
    className?: string;
}

export const LoadingState: React.FC<LoadingStateProps> = ({
    message = 'Memuat data…',
    description,
    className,
}) => {
    return (
        <div
            className={clsx(
                'flex flex-col items-center justify-center p-12 text-center rounded-xl border border-dashed border-neutral-200 bg-white/50 min-h-[220px]',
                className
            )}
            role="status"
            aria-live="polite"
        >
            <Loader2 className="h-8 w-8 text-brand-red animate-spin mb-3" aria-hidden="true" />
            <p className="text-sm font-semibold text-neutral-800">{message}</p>
            {description && <p className="text-xs text-neutral-400 mt-1 max-w-sm">{description}</p>}
        </div>
    );
};

export const Skeleton: React.FC<{ className?: string }> = ({ className }) => {
    return (
        <div
            className={clsx('animate-pulse rounded-md bg-neutral-200/80', className)}
            aria-hidden="true"
        />
    );
};

