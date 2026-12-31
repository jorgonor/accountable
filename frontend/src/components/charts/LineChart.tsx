// Line chart: won revenue month by month (dashboard).
// Hand-rolled SVG so the app stays dependency-free and works offline.

import { formatCurrency } from '../../lib/format';

interface LineChartPoint {
    month: string; // "YYYY-MM"
    won_value_cents: number;
}

interface LineChartProps {
    data: LineChartPoint[];
    height?: number;
    currency?: string;
}

const MONTH_LABELS: Record<string, string> = {
    '01': 'Jan',
    '02': 'Feb',
    '03': 'Mar',
    '04': 'Apr',
    '05': 'May',
    '06': 'Jun',
    '07': 'Jul',
    '08': 'Aug',
    '09': 'Sep',
    '10': 'Oct',
    '11': 'Nov',
    '12': 'Dec',
};

function monthLabel(month: string): string {
    const match = /^(\d{4})-(\d{2})$/.exec(month);
    if (match) return MONTH_LABELS[match[2]];
    return month;
}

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

export function LineChart({
    data,
    height = 220,
    currency = 'USD',
}: LineChartProps) {
    const padding = { left: 56, right: 18, top: 16, bottom: 30 };
    const viewBoxWidth = 700;
    const plotWidth = viewBoxWidth - padding.left - padding.right;
    const plotHeight = height - padding.top - padding.bottom;

    if (data.length === 0) {
        return (
            <div
                data-testid="line-chart-empty"
                className="empty-state"
                role="region"
                aria-label="Revenue won by month"
            >
                <p>No won revenue yet.</p>
            </div>
        );
    }

    const values = data.map((d) => d.won_value_cents);
    const maxValue = niceMax(Math.max(...values));
    const hasMultiple = data.length > 1;

    const xFor = (index: number): number =>
        padding.left +
        (hasMultiple ? (index / (data.length - 1)) * plotWidth : plotWidth / 2);
    const yFor = (value: number): number =>
        padding.top + plotHeight - (value / maxValue) * plotHeight;

    // Baseline and two intermediate levels for the y axis labels.
    const labelValues = [0, Math.round(maxValue / 2), maxValue];

    const points = data
        .map((d, i) => `${xFor(i)},${yFor(d.won_value_cents)}`)
        .join(' ');

    return (
        <section className="chart-card" aria-label="Revenue won by month">
            <h3>Revenue won by month</h3>
            <svg
                data-testid="line-chart"
                role="img"
                aria-label="Line chart of revenue won by month"
                width="100%"
                height={height}
                viewBox={`0 0 ${viewBoxWidth} ${height}`}
            >
                <defs>
                    <linearGradient
                        id="line-gradient"
                        x1="0"
                        x2="0"
                        y1="0"
                        y2="1"
                    >
                        <stop
                            offset="0%"
                            stopColor="#06D6A0"
                            stopOpacity="0.35"
                        />
                        <stop
                            offset="100%"
                            stopColor="#06D6A0"
                            stopOpacity="0"
                        />
                    </linearGradient>
                </defs>
                {/* Area fill under the line. */}
                <path
                    d={`M${padding.left},${padding.top + plotHeight} L${points} L${xFor(
                        data.length - 1,
                    )},${padding.top + plotHeight} Z`}
                    fill="url(#line-gradient)"
                />
                {/* Line. */}
                <polyline
                    points={points}
                    fill="none"
                    stroke="#06D6A0"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />
                {/* Dots. */}
                {data.map((d, i) => (
                    <circle
                        key={d.month}
                        cx={xFor(i)}
                        cy={yFor(d.won_value_cents)}
                        r="5"
                        fill="var(--ink)"
                    />
                ))}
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
                {/* X axis labels. */}
                {data.map((d, i) => (
                    <text
                        key={d.month}
                        x={xFor(i)}
                        y={padding.top + plotHeight + 20}
                        fontFamily="var(--font-mono)"
                        fontSize="10"
                        fill="var(--muted)"
                        textAnchor="middle"
                    >
                        {monthLabel(d.month)}
                    </text>
                ))}
            </svg>
            <ul className="leg">
                {data.map((d) => (
                    <li key={d.month} className="leg-item">
                        <span
                            className="leg-dot"
                            style={{ background: '#06D6A0' }}
                            aria-hidden="true"
                        />
                        {d.month} —{' '}
                        {formatCurrency(d.won_value_cents, currency)}
                    </li>
                ))}
            </ul>
        </section>
    );
}

export default LineChart;
