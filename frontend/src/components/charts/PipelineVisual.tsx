// Pipeline visual: compact board summary for the dashboard.
// One column per stage with deal cards and per-column value / expected revenue.

import type { Deal, DealStage } from '../../types';
import { api } from '../../lib/api';
import { useResource } from '../../lib/hooks';
import { STAGE_ORDER, stageLabel } from '../../lib/constants';
import { expectedRevenueCents } from '../../lib/deals';
import { formatCurrency, formatNumber } from '../../lib/format';
import { stageTone } from '../Badge';
import { EmptyState } from '../EmptyState';

interface PipelineColumnPayload {
    stage: string;
    deals: Deal[];
}

interface PipelineVisualProps {
    columns: PipelineColumnPayload[];
}

function columnTotals(deals: Deal[]): { value: number; expected: number } {
    const value = deals.reduce((sum, d) => sum + d.value_cents, 0);
    const expected = deals.reduce((sum, d) => sum + expectedRevenueCents(d), 0);
    return { value, expected };
}

export function PipelineVisual({ columns }: PipelineVisualProps) {
    const ordered = [...columns].sort(
        (a, b) =>
            (STAGE_ORDER[a.stage as DealStage] ?? 99) -
            (STAGE_ORDER[b.stage as DealStage] ?? 99),
    );

    if (ordered.length === 0 || ordered.every((c) => c.deals.length === 0)) {
        return (
            <section className="pipeline-visual">
                <EmptyState message="No deals in the pipeline." />
            </section>
        );
    }

    return (
        <section
            className="pipeline-visual"
            data-testid="pipeline-visual"
            aria-label="Pipeline at a glance"
        >
            <div className="pv-cols">
                {ordered.map((column) => {
                    const deals = column.deals;
                    const { value, expected } = columnTotals(deals);
                    return (
                        <div
                            key={column.stage}
                            data-testid={`pv-col-${column.stage}`}
                            className="pv-col"
                        >
                            <div className="t">
                                {stageLabel(column.stage as DealStage)}
                            </div>
                            {deals.map((deal) => (
                                <div
                                    key={deal.id}
                                    data-testid={`pv-deal-${deal.id}`}
                                    className="pv-card"
                                    style={{
                                        borderLeft: `3px solid ${stageTone(deal.stage)}`,
                                    }}
                                >
                                    <div className="name">{deal.name}</div>
                                    <div className="val">
                                        {formatCurrency(deal.value_cents)}
                                    </div>
                                </div>
                            ))}
                            <div className="pv-tot">
                                {formatCurrency(value)} {'·'} exp.{' '}
                                {formatCurrency(expected)}
                            </div>
                        </div>
                    );
                })}
            </div>
            <p className="pv-note">
                {formatNumber(
                    ordered.reduce((sum, c) => sum + c.deals.length, 0),
                )}{' '}
                open deals across{' '}
                {ordered.filter((c) => c.deals.length > 0).length} stage
                {ordered.filter((c) => c.deals.length > 0).length === 1
                    ? ''
                    : 's'}
                .
            </p>
        </section>
    );
}

// Fetch the live board summary when used standalone.
export function PipelineVisualBoard() {
    const pipeline = useResource(() => api.pipeline.list(), []);
    if (pipeline.error) return null;
    if (pipeline.loading || !pipeline.data) return null;
    return <PipelineVisual columns={pipeline.data.columns} />;
}

export default PipelineVisual;
