import React from 'react';
import clsx from 'clsx';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from './Button';

export interface ErrorStateProps {
    title?: string;
    message: string;
    onRetry?: () => void;
    className?: string;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
    title = 'Gagal Mengambil Data',
    message,
    onRetry,
    className,
}) => {
    return (
        <div
            className={clsx(
                'flex flex-col items-center justify-center p-8 text-center rounded-xl border border-neutral-200 border-t-2 border-t-[#D6001C] bg-white min-h-[220px]',
                className
            )}
            role="alert"
        >
            <div className="h-11 w-11 rounded-full bg-neutral-100 border border-neutral-200 flex items-center justify-center text-[#D6001C] mb-3">
                <AlertTriangle className="h-5 w-5" />
            </div>
            <h4 className="text-sm font-bold text-neutral-900">{title}</h4>
            <p className="text-xs text-neutral-600 max-w-md mt-1 mb-4">{message}</p>
            {onRetry && (
                <Button
                    variant="outline"
                    size="sm"
                    onClick={onRetry}
                    leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                    className="border-neutral-300 text-neutral-800 hover:bg-neutral-50"
                >
                    Coba Lagi
                </Button>
            )}
        </div>
    );
};

