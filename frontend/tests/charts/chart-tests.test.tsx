// Dashboard chart unit tests (T5).
//
// Covers the line chart (won revenue by month), the bar chart (funnel value
// by stage) and the pipeline visual (board summary), including their empty
// states. The charts are hand-rolled SVG, so they render in jsdom without any
// charting library.

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { LineChart } from '../../src/components/charts/LineChart';
import { BarChart } from '../../src/components/charts/BarChart';
import { PipelineVisual } from '../../src/components/charts/PipelineVisual';
import type { Deal } from '../../src/types';

afterEach(() => {
    cleanup();
});

function deal(overrides: Partial<Deal>): Deal {
    return {
        id: 0,
        organization_id: 1,
        contact_id: null,
        name: 'Deal',
        stage: 'new',
        value_cents: 100000,
        probability: 10,
        expected_close_date: null,
        actual_close_date: null,
        position: 1,
        created_at: '2026-01-01T00:00:00',
        updated_at: '2026-01-01T00:00:00',
        deleted_at: null,
        ...overrides,
    };
}

describe('LineChart (won revenue by month)', () => {
    test('renders the won revenue points and value labels', () => {
        render(
            <LineChart
                data={[
                    { month: '2026-11', won_value_cents: 3900000 },
                    { month: '2026-12', won_value_cents: 4500000 },
                ]}
            />,
        );
        const chart = screen.getByTestId('line-chart');
        expect(chart).toBeDefined();
        expect(screen.getByText(/\$39,000\.00/)).toBeDefined();
        expect(screen.getByText(/\$45,000\.00/)).toBeDefined();
        expect(screen.getByText('Nov')).toBeDefined();
        expect(screen.getByText('Dec')).toBeDefined();
    });

    test('shows an empty state when there is no won revenue', () => {
        render(<LineChart data={[]} />);
        expect(screen.getByTestId('line-chart-empty')).toBeDefined();
        expect(screen.getByText(/no won revenue yet/i)).toBeDefined();
        expect(screen.queryByTestId('line-chart')).toBeNull();
    });
});

describe('BarChart (funnel value by stage)', () => {
    test('renders one bar per stage with values', () => {
        render(
            <BarChart
                funnel={{
                    new: 1200000,
                    qualified: 2500000,
                    proposal: 7500000,
                    negotiation: 12000000,
                    won: 4500000,
                    lost: 800000,
                }}
            />,
        );
        const chart = screen.getByTestId('bar-chart');
        expect(chart).toBeDefined();
        expect(screen.getAllByText(/\$12,000\.00/).length).toBeGreaterThan(0);
        expect(screen.getAllByText(/\$120,000\.00/).length).toBeGreaterThan(0);
        expect(screen.getByText('New')).toBeDefined();
        expect(screen.getByText('Lost')).toBeDefined();
    });

    test('shows an empty state when there are no deals', () => {
        render(
            <BarChart
                funnel={{
                    new: 0,
                    qualified: 0,
                    proposal: 0,
                    negotiation: 0,
                    won: 0,
                    lost: 0,
                }}
            />,
        );
        expect(screen.getByTestId('bar-chart-empty')).toBeDefined();
        expect(screen.getByText(/no deals yet/i)).toBeDefined();
        expect(screen.queryByTestId('bar-chart')).toBeNull();
    });
});

describe('PipelineVisual (board summary)', () => {
    test('renders columns with deal cards and column totals', () => {
        render(
            <PipelineVisual
                columns={[
                    {
                        stage: 'new',
                        deals: [
                            deal({
                                id: 1,
                                name: 'Security audit',
                                value_cents: 500000,
                                probability: 10,
                            }),
                        ],
                    },
                    {
                        stage: 'won',
                        deals: [
                            deal({
                                id: 2,
                                name: 'Licensing deal',
                                stage: 'won',
                                value_cents: 4500000,
                                probability: 100,
                            }),
                        ],
                    },
                ]}
            />,
        );
        expect(screen.getByTestId('pipeline-visual')).toBeDefined();
        expect(screen.getByTestId('pv-col-new')).toBeDefined();
        expect(screen.getByTestId('pv-col-won')).toBeDefined();
        expect(screen.getByTestId('pv-deal-1')).toBeDefined();
        expect(screen.getByTestId('pv-deal-2')).toBeDefined();
        expect(screen.getByText('$5,000.00')).toBeDefined();
        expect(screen.getByText('$45,000.00')).toBeDefined();
        // Column totals: value · expected revenue.
        const newCol = screen.getByTestId('pv-col-new');
        expect(within(newCol).getByText(/\$500\.00/)).toBeDefined();
        const wonCol = screen.getByTestId('pv-col-won');
        expect(
            within(wonCol).getByText(/\$45,000\.00 · exp\. \$45,000\.00/),
        ).toBeDefined();
    });

    test('shows an empty state when there are no deals', () => {
        render(
            <PipelineVisual
                columns={[
                    { stage: 'new', deals: [] },
                    { stage: 'qualified', deals: [] },
                ]}
            />,
        );
        expect(screen.getByText(/no deals in the pipeline/i)).toBeDefined();
        expect(screen.queryByTestId('pv-col-new')).toBeNull();
    });
});
