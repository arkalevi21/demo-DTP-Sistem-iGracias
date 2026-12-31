import React from 'react';
import clsx from 'clsx';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
    hoverable?: boolean;
}

export const Card: React.FC<CardProps> = ({
    children,
    className,
    hoverable = false,
    ...props
}) => {
    return (
        <div
            className={clsx(
                'rounded-2xl border border-neutral-200/90 bg-white shadow-2xs',
                hoverable && 'hover:shadow-md hover:border-neutral-300 transition-all duration-200',
                className
            )}
            {...props}
        >
            {children}
        </div>
    );
};

export const CardHeader: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
    children,
    className,
    ...props
}) => {
    return (
        <div
            className={clsx('border-b border-neutral-100 p-5 sm:p-6', className)}
            {...props}
        >
            {children}
        </div>
    );
};

export const CardBody: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
    children,
    className,
    ...props
}) => {
    return (
        <div className={clsx('p-5 sm:p-6', className)} {...props}>
            {children}
        </div>
    );
};

export const CardFooter: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
    children,
    className,
    ...props
}) => {
    return (
        <div
            className={clsx(
                'border-t border-neutral-100 bg-neutral-50/50 p-4 sm:p-5 rounded-b-2xl',
                className
            )}
            {...props}
        >
            {children}
        </div>
    );
};

