// Shared form field wrapper: label, control, optional hint and error.

import type { ReactNode } from 'react';

interface FieldProps {
    label: string;
    htmlFor: string;
    hint?: string;
    error?: string;
    children: ReactNode;
}

export function Field({ label, htmlFor, hint, error, children }: FieldProps) {
    return (
        <div className="field">
            <label htmlFor={htmlFor}>{label}</label>
            {children}
            {hint && <p className="field-hint">{hint}</p>}
            {error && (
                <p className="field-error" aria-live="polite">
                    {error}
                </p>
            )}
        </div>
    );
}
