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
                'flex flex-col items-center justify-center p-8 text-center rounded-xl border border-red-200 bg-red-50/50 min-h-[220px]',
                className
            )}
            role="alert"
        >
            <div className="h-12 w-12 rounded-full bg-red-100 flex items-center justify-center text-red-600 mb-3">
                <AlertTriangle className="h-6 w-6" />
            </div>
            <h4 className="text-sm font-bold text-red-900">{title}</h4>
            <p className="text-xs text-red-700 max-w-md mt-1 mb-4">{message}</p>
            {onRetry && (
                <Button
                    variant="outline"
                    size="sm"
                    onClick={onRetry}
                    leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                    className="border-red-300 text-red-800 hover:bg-red-100/60"
                >
                    Coba Lagi
                </Button>
            )}
        </div>
    );
};

