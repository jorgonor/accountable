// Confirmation dialog for destructive actions. States what will happen to
// linked records before anything is deleted.

import type { ReactNode } from 'react';
import { Modal } from './Modal';

interface ConfirmDialogProps {
    open: boolean;
    title: string;
    message: ReactNode;
    confirmLabel?: string;
    cancelLabel?: string;
    destructive?: boolean;
    onConfirm: () => void;
    onCancel: () => void;
}

export function ConfirmDialog({
    open,
    title,
    message,
    confirmLabel = 'Delete',
    cancelLabel = 'Cancel',
    destructive = true,
    onConfirm,
    onCancel,
}: ConfirmDialogProps) {
    return (
        <Modal open={open} title={title} onClose={onCancel}>
            <div className="confirm-message">{message}</div>
            <div className="confirm-actions">
                <button type="button" className="button" onClick={onCancel}>
                    {cancelLabel}
                </button>
                <button
                    type="button"
                    className={
                        destructive
                            ? 'button button-danger'
                            : 'button button-primary'
                    }
                    onClick={onConfirm}
                >
                    {confirmLabel}
                </button>
            </div>
        </Modal>
    );
}
