import React from 'react';
import clsx from 'clsx';
import { LucideIcon, Inbox } from 'lucide-react';
import { Button } from './Button';

export interface EmptyStateProps {
    title: string;
    description: string;
    icon?: LucideIcon;
    actionLabel?: string;
    onAction?: () => void;
    className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
    title,
    description,
    icon: Icon = Inbox,
    actionLabel,
    onAction,
    className,
}) => {
    return (
        <div
            className={clsx(
                'flex flex-col items-center justify-center p-8 sm:p-12 text-center rounded-xl border border-dashed border-neutral-300 bg-white min-h-[260px]',
                className
            )}
        >
            <div className="h-12 w-12 rounded-full bg-neutral-100 flex items-center justify-center text-neutral-400 mb-4">
                <Icon className="h-6 w-6" />
            </div>
            <h3 className="text-base font-bold text-neutral-800">{title}</h3>
            <p className="text-xs sm:text-sm text-neutral-500 max-w-sm mt-1 mb-5">
                {description}
            </p>
            {actionLabel && onAction && (
                <Button variant="outline" size="sm" onClick={onAction}>
                    {actionLabel}
                </Button>
            )}
        </div>
    );
};

