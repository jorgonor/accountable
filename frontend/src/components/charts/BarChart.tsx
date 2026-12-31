// Bar chart: funnel value by stage (dashboard).
// Hand-rolled SVG so the app stays dependency-free and works offline.

import type { DealStage } from '../../types';
import { formatCurrency } from '../../lib/format';

interface BarChartProps {
    funnel: Record<DealStage, number>; // value_cents per stage
    height?: number;
    currency?: string;
}

// Brand tones per stage: open stages use Sea Green / Marigold / Coral / Cerulean;
// Won is slate, Lost is Raspberry (mockup-2-color).
const STAGE_COLOR: Record<DealStage, string> = {
    new: '#06D6A0',
    qualified: '#FFC145',
    proposal: '#F78C6B',
    negotiation: '#118AB2',
    won: '#9FB3B8',
    lost: '#EF476F',
};

function niceMax(value: number): number {
    if (!Number.isFinite(value) || value <= 0) return 1;
    const power = Math.pow(10, Math.floor(Math.log10(value)));
    const normalized = value / power;
    // Round up to the nearest 1 / 2 / 5 × power of ten so the max always
    // covers the largest data point.
    let multiplier = 1;
    if (normalized > 5) multiplier = 10;
    else if (normalized > 2) multiplier = 5;
    else if (normalized > 1) multiplier = 2;
    return multiplier * power;
}

export function BarChart({
    funnel,
    height = 220,
    currency = 'USD',
}: BarChartProps) {
    const stages: DealStage[] = [
        'new',
        'qualified',
        'proposal',
        'negotiation',
        'won',
        'lost',
    ];
    const padding = { left: 56, right: 26, top: 16, bottom: 34 };
    const viewBoxWidth = 700;
    const plotWidth = viewBoxWidth - padding.left - padding.right;
    const plotHeight = height - padding.top - padding.bottom;

    const values = stages.map((stage) => funnel[stage] ?? 0);
    const maxValue = niceMax(Math.max(...values));
    const barWidth = (plotWidth / stages.length) * 0.6;
    const hasMultiple = values.some((v) => v > 0);

    if (!hasMultiple) {
        return (
            <section className="chart-card" aria-label="Funnel value by stage">
                <h3>Funnel value by stage</h3>
                <div
                    data-testid="bar-chart-empty"
                    className="empty-state"
                    role="region"
                    aria-label="Funnel value by stage"
                >
                    <p>No deals yet.</p>
                </div>
            </section>
        );
    }

    const yFor = (value: number): number =>
        padding.top + plotHeight - (value / maxValue) * plotHeight;
    const xCenter = (index: number): number =>
        padding.left + (index + 0.5) * (plotWidth / stages.length);

    const labelValues = [0, Math.round(maxValue / 2), maxValue];

    return (
        <section className="chart-card" aria-label="Funnel value by stage">
            <h3>Funnel value by stage</h3>
            <svg
                data-testid="bar-chart"
                role="img"
                aria-label="Bar chart of funnel value by stage"
                width="100%"
                height={height}
                viewBox={`0 0 ${viewBoxWidth} ${height}`}
            >
                {/* Y axis labels. */}
                {labelValues.map((value) => {
                    const y = yFor(value);
                    return (
                        <text
                            key={value}
                            x={padding.left - 8}
                            y={y + 4}
                            fontFamily="var(--font-mono)"
                            fontSize="10"
                            fill="var(--muted)"
                            textAnchor="end"
                        >
                            {formatCurrency(value, currency)}
                        </text>
                    );
                })}
                {/* Baseline. */}
                <line
                    x1={padding.left}
                    y1={padding.top + plotHeight}
                    x2={viewBoxWidth - padding.right}
                    y2={padding.top + plotHeight}
                    stroke="var(--line)"
                    strokeWidth="1"
                />
                {/* Bars and stage labels. */}
                {stages.map((stage, index) => {
                    const value = funnel[stage] ?? 0;
                    const x = xCenter(index) - barWidth / 2;
                    const y = yFor(value);
                    const barHeight = plotHeight - (y - padding.top);
                    return (
                        <g key={stage}>
                            <rect
                                x={x}
                                y={y}
                                width={barWidth}
                                height={Math.max(barHeight, 1)}
                                fill={STAGE_COLOR[stage]}
                            />
                            {value > 0 && (
                                <text
                                    x={xCenter(index)}
                                    y={y - 6}
                                    fontFamily="var(--font-mono)"
                                    fontSize="10"
                                    fill="var(--muted)"
                                    textAnchor="middle"
                                >
                                    {formatCurrency(value, currency)}
                                </text>
                            )}
                            <text
                                x={xCenter(index)}
                                y={padding.top + plotHeight + 20}
                                fontFamily="var(--font-mono)"
                                fontSize="10"
                                fill="var(--muted)"
                                textAnchor="middle"
                            >
                                {stage.charAt(0).toUpperCase() + stage.slice(1)}
                            </text>
                        </g>
                    );
                })}
            </svg>
            <ul className="leg">
                {stages.map((stage) => {
                    const value = funnel[stage] ?? 0;
                    if (value === 0) return null;
                    return (
                        <li key={stage} className="leg-item">
                            <span
                                className="leg-dot"
                                style={{ background: STAGE_COLOR[stage] }}
                                aria-hidden="true"
                            />
                            {stage.charAt(0).toUpperCase() + stage.slice(1)} —{' '}
                            {formatCurrency(value, currency)}
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}

export default BarChart;
