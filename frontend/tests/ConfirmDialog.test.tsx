// ConfirmDialog tests: destructive actions always ask first.

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { ConfirmDialog } from '../src/components/ConfirmDialog';

afterEach(cleanup);

describe('ConfirmDialog', () => {
    test('shows the message and confirms on confirm', () => {
        const onConfirm = vi.fn();
        const onCancel = vi.fn();
        render(
            <ConfirmDialog
                open
                title="Delete Acme?"
                message={<p>This also deletes 2 contacts and 1 deal.</p>}
                onConfirm={onConfirm}
                onCancel={onCancel}
            />,
        );
        expect(screen.getByRole('dialog')).toBeDefined();
        expect(
            screen.getByText('This also deletes 2 contacts and 1 deal.'),
        ).toBeDefined();
        fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
        expect(onConfirm).toHaveBeenCalledTimes(1);
    });

    test('cancel closes without confirming', () => {
        const onConfirm = vi.fn();
        const onCancel = vi.fn();
        render(
            <ConfirmDialog
                open
                title="Delete Acme?"
                message={<p>Are you sure?</p>}
                onConfirm={onConfirm}
                onCancel={onCancel}
            />,
        );
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        expect(onCancel).toHaveBeenCalledTimes(1);
        expect(onConfirm).not.toHaveBeenCalled();
    });

    test('Escape cancels', () => {
        const onCancel = vi.fn();
        render(
            <ConfirmDialog
                open
                title="Delete Acme?"
                message={<p>Are you sure?</p>}
                onConfirm={vi.fn()}
                onCancel={onCancel}
            />,
        );
        fireEvent.keyDown(document, { key: 'Escape' });
        expect(onCancel).toHaveBeenCalledTimes(1);
    });
});
