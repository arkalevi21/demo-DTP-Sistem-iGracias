import React from 'react';
import clsx from 'clsx';

export interface PageHeaderProps {
    title: string;
    description?: string;
    badge?: React.ReactNode;
    actions?: React.ReactNode;
    breadcrumbs?: { label: string; href?: string }[];
    className?: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
    title,
    description,
    badge,
    actions,
    breadcrumbs,
    className,
}) => {
    return (
        <div className={clsx('space-y-2 mb-6 sm:mb-8', className)}>
            {breadcrumbs && breadcrumbs.length > 0 && (
                <nav className="flex items-center gap-1.5 text-xs text-neutral-400 mb-2">
                    {breadcrumbs.map((crumb, idx) => (
                        <React.Fragment key={idx}>
                            {crumb.href ? (
                                <a
                                    href={crumb.href}
                                    className="hover:text-brand-red transition-colors"
                                >
                                    {crumb.label}
                                </a>
                            ) : (
                                <span className="text-neutral-700 font-medium">{crumb.label}</span>
                            )}
                            {idx < breadcrumbs.length - 1 && <span>/</span>}
                        </React.Fragment>
                    ))}
                </nav>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                    <div className="flex items-center gap-3">
                        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-neutral-900">
                            {title}
                        </h1>
                        {badge && <div>{badge}</div>}
                    </div>
                    {description && (
                        <p className="text-sm text-neutral-500 max-w-2xl">{description}</p>
                    )}
                </div>

                {actions && <div className="flex items-center gap-3 shrink-0">{actions}</div>}
            </div>
        </div>
    );
};

