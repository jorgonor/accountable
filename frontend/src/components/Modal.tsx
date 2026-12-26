// Accessible modal dialog: focus trap, Escape to close, labelled title.

import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';

interface ModalProps {
    open: boolean;
    title: string;
    onClose: () => void;
    children: ReactNode;
    footer?: ReactNode;
    wide?: boolean;
}

const FOCUSABLE =
    'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

export function Modal({
    open,
    title,
    onClose,
    children,
    footer,
    wide = false,
}: ModalProps) {
    const titleId = useId();
    const dialogRef = useRef<HTMLDivElement>(null);
    const restoreFocusTo = useRef<HTMLElement | null>(null);

    useEffect(() => {
        if (!open) return;
        restoreFocusTo.current = document.activeElement as HTMLElement | null;
        const dialog = dialogRef.current;
        if (!dialog) return;

        const focusables = () =>
            Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
                (el) => !el.hasAttribute('disabled'),
            );

        const first = focusables()[0];
        (first ?? dialog).focus();

        function onKeyDown(event: KeyboardEvent) {
            if (event.key === 'Escape') {
                event.preventDefault();
                onClose();
                return;
            }
            if (event.key !== 'Tab') return;
            const items = focusables();
            if (items.length === 0) {
                event.preventDefault();
                return;
            }
            const firstItem = items[0];
            const lastItem = items[items.length - 1];
            const active = document.activeElement;
            if (event.shiftKey && (active === firstItem || active === dialog)) {
                event.preventDefault();
                lastItem.focus();
            } else if (!event.shiftKey && active === lastItem) {
                event.preventDefault();
                firstItem.focus();
            }
        }

        document.addEventListener('keydown', onKeyDown, true);
        return () => {
            document.removeEventListener('keydown', onKeyDown, true);
            restoreFocusTo.current?.focus?.();
        };
    }, [open, onClose]);

    if (!open) return null;

    return (
        <div
            className="modal-overlay"
            role="button"
            aria-label="Close modal"
            tabIndex={0}
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) onClose();
            }}
            onKeyDown={(event) => {
                // Only the backdrop itself may close on Enter/Space. Keydown
                // events from controls inside the dialog (typing a space in
                // a text field, activating a button) bubble to this overlay;
                // without this check they would close the modal.
                if (event.target !== event.currentTarget) return;
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onClose();
                }
            }}
        >
            <div
                className={wide ? 'modal modal-wide' : 'modal'}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                ref={dialogRef}
                tabIndex={-1}
            >
                <div className="modal-header">
                    <h2 id={titleId}>{title}</h2>
                    <button
                        type="button"
                        className="icon-button"
                        aria-label="Close"
                        onClick={onClose}
                    >
                        <span aria-hidden="true">✕</span>
                    </button>
                </div>
                <div className="modal-body">{children}</div>
                {footer && <div className="modal-footer">{footer}</div>}
            </div>
        </div>
    );
}
