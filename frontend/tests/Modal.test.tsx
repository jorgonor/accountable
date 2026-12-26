// Modal tests: keystrokes inside the dialog must not close it. Regression
// test for the backdrop handler closing the modal when Space (or Enter)
// was pressed in a form field, since those events bubble to the overlay.

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { Modal } from '../src/components/Modal';

afterEach(cleanup);

function renderModalWithInput(onClose = vi.fn()) {
    render(
        <Modal open title="Add deal" onClose={onClose}>
            <label htmlFor="deal-name">Name</label>
            <input id="deal-name" />
            <button type="button">Save</button>
        </Modal>,
    );
    return onClose;
}

describe('Modal', () => {
    test('Space typed in a field inside the dialog does not close it', () => {
        const onClose = renderModalWithInput();
        fireEvent.keyDown(screen.getByLabelText('Name'), { key: ' ' });
        expect(onClose).not.toHaveBeenCalled();
        expect(screen.getByRole('dialog')).toBeDefined();
    });

    test('Enter pressed in a field inside the dialog does not close it', () => {
        const onClose = renderModalWithInput();
        fireEvent.keyDown(screen.getByLabelText('Name'), { key: 'Enter' });
        expect(onClose).not.toHaveBeenCalled();
    });

    test('Space on a button inside the dialog does not close it via the backdrop', () => {
        const onClose = renderModalWithInput();
        fireEvent.keyDown(screen.getByRole('button', { name: 'Save' }), {
            key: ' ',
        });
        expect(onClose).not.toHaveBeenCalled();
    });

    test('Space on the backdrop itself still closes the modal', () => {
        const onClose = renderModalWithInput();
        fireEvent.keyDown(screen.getByLabelText('Close modal'), { key: ' ' });
        expect(onClose).toHaveBeenCalledTimes(1);
    });
});
