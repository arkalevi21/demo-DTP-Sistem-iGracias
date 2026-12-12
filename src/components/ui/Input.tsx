'use client';

import React from 'react';
import clsx from 'clsx';
import { AlertCircle } from 'lucide-react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
    label?: string;
    helperText?: string;
    error?: string;
    leftIcon?: React.ReactNode;
    rightIcon?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
    ({ label, helperText, error, leftIcon, rightIcon, className, id, ...props }, ref) => {
        const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

        return (
            <div className="w-full space-y-1.5">
                {label && (
                    <label
                        htmlFor={inputId}
                        className="block text-xs font-semibold uppercase tracking-wider text-neutral-600"
                    >
                        {label}
                        {props.required && <span className="text-red-500 ml-1">*</span>}
                    </label>
                )}

                <div className="relative rounded-lg shadow-2xs">
                    {leftIcon && (
                        <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-neutral-400">
                            {leftIcon}
                        </div>
                    )}

                    <input
                        id={inputId}
                        ref={ref}
                        className={clsx(
                            'block w-full rounded-lg border text-sm transition-colors focus:outline-none focus:ring-2',
                            'disabled:bg-neutral-50 disabled:text-neutral-400 disabled:cursor-not-allowed',
                            leftIcon ? 'pl-10' : 'pl-3.5',
                            rightIcon || error ? 'pr-10' : 'pr-3.5',
                            'py-2.5',
                            error
                                ? 'border-[#D6001C] bg-white text-neutral-900 placeholder-neutral-400 focus:border-[#D6001C] focus:ring-[#D6001C]/15'
                                : 'border-neutral-200 bg-white text-neutral-900 placeholder-neutral-400 focus:border-brand-red focus:ring-brand-red/20',
                            className
                        )}
                        {...props}
                    />

                    {error ? (
                        <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 text-red-500">
                            <AlertCircle className="h-4 w-4" />
                        </div>
                    ) : (
                        rightIcon && (
                            <div className="absolute inset-y-0 right-0 flex items-center pr-3 text-neutral-400">
                                {rightIcon}
                            </div>
                        )
                    )}
                </div>

                {error ? (
                    <p className="text-xs text-red-600 font-medium flex items-center gap-1 mt-1">
                        <span>{error}</span>
                    </p>
                ) : helperText ? (
                    <p className="text-xs text-neutral-500">{helperText}</p>
                ) : null}
            </div>
        );
    }
);

Input.displayName = 'Input';

