'use client';

import React from 'react';
import clsx from 'clsx';
import { AlertCircle, ChevronDown } from 'lucide-react';

export interface SelectOption {
    label: string;
    value: string | number;
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
    label?: string;
    helperText?: string;
    error?: string;
    options?: SelectOption[];
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
    ({ label, helperText, error, options, children, className, id, ...props }, ref) => {
        const selectId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

        return (
            <div className="w-full space-y-1.5">
                {label && (
                    <label
                        htmlFor={selectId}
                        className="block text-xs font-semibold uppercase tracking-wider text-neutral-600"
                    >
                        {label}
                        {props.required && <span className="text-red-500 ml-1">*</span>}
                    </label>
                )}

                <div className="relative rounded-lg shadow-2xs">
                    <select
                        id={selectId}
                        ref={ref}
                        className={clsx(
                            'block w-full appearance-none rounded-lg border text-sm transition-colors focus:outline-none focus:ring-2 cursor-pointer',
                            'pl-3.5 pr-10 py-2.5',
                            'disabled:bg-neutral-50 disabled:text-neutral-400 disabled:cursor-not-allowed',
                            error
                                ? 'border-[#D6001C] bg-white text-neutral-900 focus:border-[#D6001C] focus:ring-[#D6001C]/15'
                                : 'border-neutral-200 bg-white text-neutral-900 focus:border-brand-red focus:ring-brand-red/20',
                            className
                        )}
                        {...props}
                    >
                        {options
                            ? options.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                  </option>
                              ))
                            : children}
                    </select>

                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 text-neutral-400">
                        {error ? (
                            <AlertCircle className="h-4 w-4 text-red-500" />
                        ) : (
                            <ChevronDown className="h-4 w-4" />
                        )}
                    </div>
                </div>

                {error ? (
                    <p className="text-xs text-red-600 font-medium mt-1">{error}</p>
                ) : helperText ? (
                    <p className="text-xs text-neutral-500">{helperText}</p>
                ) : null}
            </div>
        );
    }
);

Select.displayName = 'Select';

