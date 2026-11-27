import React from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { LucideIcon, ArrowUpRight } from 'lucide-react';

export interface StatCardProps {
    label: string;
    value: string | number;
    icon: LucideIcon;
    color?: string;
    bg?: string; // Dipertahankan untuk backward compatibility tetapi tanpa background warna kontainer
    trend?: {
        value: string;
        isPositive?: boolean;
    };
    description?: string;
    meta?: React.ReactNode;
    href?: string;
    className?: string;
}

export const StatCard: React.FC<StatCardProps> = ({
    label,
    value,
    icon: Icon,
    color = 'text-neutral-500',
    trend,
    description,
    meta,
    href,
    className,
}) => {
    const cardContent = (
        <div
            className={clsx(
                'group relative bg-white p-5 rounded-xl border border-neutral-200/90 shadow-2xs hover:border-neutral-300 hover:shadow-xs transition-all duration-200 flex flex-col justify-between',
                href && 'cursor-pointer',
                className
            )}
        >
            <div>
                {/* Header: Label & Naked Minimal Icon */}
                <div className="flex items-center justify-between text-neutral-500 mb-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 truncate">
                        {label}
                    </span>
                    <div className="flex items-center gap-1">
                        <Icon className={clsx('h-4 w-4 stroke-[1.8] text-neutral-400 group-hover:text-neutral-700 transition-colors', color)} />
                        {href && (
                            <ArrowUpRight className="h-3.5 w-3.5 text-neutral-300 opacity-0 group-hover:opacity-100 group-hover:text-neutral-500 transition-all -ml-0.5" />
                        )}
                    </div>
                </div>

                {/* Main Metric Value */}
                <div className="text-2xl sm:text-3xl font-bold tracking-tight text-neutral-900">
                    {value}
                </div>
            </div>

            {/* Bottom Meta / Trend */}
            <div className="mt-3 pt-3 border-t border-neutral-100 text-xs">
                {meta ? (
                    <div>{meta}</div>
                ) : trend ? (
                    <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                            className={clsx(
                                'font-medium inline-flex items-center',
                                trend.isPositive ? 'text-emerald-700' : 'text-red-700'
                            )}
                        >
                            {trend.value}
                        </span>
                        {description && <span className="text-neutral-400">• {description}</span>}
                    </div>
                ) : description ? (
                    <span className="text-neutral-400">{description}</span>
                ) : null}
            </div>
        </div>
    );

    if (href) {
        return (
            <Link href={href} className="block">
                {cardContent}
            </Link>
        );
    }

    return cardContent;
};

