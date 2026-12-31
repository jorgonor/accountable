// Dashboard landing page (/): headline metrics, won-revenue line chart,
// funnel bar chart, pipeline visual, recent activity and upcoming/overdue
// follow-ups. All figures recompute when the data changes (refetch on focus
// so a deal marked won/lost or a follow-up added/done is reflected).

import { useCallback, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
    api,
    errorMessage,
    type DashboardData,
    type PipelinePayload,
} from '../lib/api';
import { useResource, type ResourceState } from '../lib/hooks';
import { isOpenStage } from '../lib/constants';
import { formatActivityAttribution } from '../lib/attribution';
import { isDealLate } from '../lib/deals';
import {
    formatCurrency,
    formatDate,
    formatDateTime,
    formatNumber,
    todayString,
} from '../lib/format';
import type {
    Activity,
    Contact,
    Deal,
    DealStage,
    Organization,
} from '../types';
import { BarChart } from '../components/charts/BarChart';
import { LineChart } from '../components/charts/LineChart';
import { PipelineVisual } from '../components/charts/PipelineVisual';
import { EmptyState } from '../components/EmptyState';
import { ErrorNotice } from '../components/ErrorNotice';
import { PageHeader } from '../components/PageHeader';
import { useToast } from '../components/Toast';
import { CurrencySelector } from '../components/CurrencySelector';
import type { Currency } from '../types';

const METRIC_COLORS: Record<string, string> = {
    'open-pipeline': 'sea',
    'expected-revenue': 'marigold',
    'won-this-month': 'coral',
    'follow-ups-due': 'cerulean',
    'late-deals': 'raspberry',
};

function activityMeta(
    activity: Activity,
    dealById: Map<number, Deal>,
    contactNameById: Map<number, string>,
    orgNameById: Map<number, string>,
): string {
    if (activity.deal_id !== null && activity.deal_id !== undefined) {
        const deal = dealById.get(activity.deal_id);
        const org = deal
            ? (orgNameById.get(deal.organization_id) ?? null)
            : null;
        const dealName = deal ? deal.name : 'a deal';
        return org ? `${org} · ${dealName}` : dealName;
    }
    if (activity.contact_id !== null && activity.contact_id !== undefined) {
        const contactName =
            contactNameById.get(activity.contact_id) ?? 'a contact';
        return contactName;
    }
    return '';
}

function isStageChange(activity: Activity): boolean {
    return /^Moved from /.test(activity.description ?? '');
}

function relativeFollowUpLabel(
    followUpDate: string | null,
    today: string,
): string {
    if (followUpDate === null) return today;
    if (followUpDate === today) return 'Due today';
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowString = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
    if (followUpDate === tomorrowString) return 'Due tomorrow';
    return formatDate(followUpDate);
}

interface HeadlineMetricsProps {
    openPipelineValue: number;
    openDealsCount: number;
    openPipelineExpected: number;
    wonThisMonthCents: number;
    wonThisMonthCount: number;
    followUpsDue: number;
    overdueCount: number;
    upcomingCount: number;
    lateDealsCount: number;
    currency?: Currency;
}

function HeadlineMetrics({
    openPipelineValue,
    openDealsCount,
    openPipelineExpected,
    wonThisMonthCents,
    wonThisMonthCount,
    followUpsDue,
    overdueCount,
    upcomingCount,
    lateDealsCount,
    currency = 'USD',
}: HeadlineMetricsProps) {
    return (
        <div className="metrics">
            <div
                className={`metric metric-open-pipeline ${METRIC_COLORS['open-pipeline']}`}
            >
                <div className="label">Open pipeline</div>
                <div className="value">
                    {formatCurrency(openPipelineValue, currency)}
                </div>
                <div className="delta">
                    {formatNumber(openDealsCount)} open deal
                    {openDealsCount === 1 ? '' : 's'}
                </div>
            </div>
            <div
                className={`metric metric-expected-revenue ${METRIC_COLORS['expected-revenue']}`}
            >
                <div className="label">Expected revenue</div>
                <div className="value">
                    {formatCurrency(openPipelineExpected, currency)}
                </div>
                <div className="delta">value × probability</div>
            </div>
            <div
                className={`metric metric-won-this-month ${METRIC_COLORS['won-this-month']}`}
            >
                <div className="label">Won this month</div>
                <div className="value">
                    {formatCurrency(wonThisMonthCents, currency)}
                </div>
                <div className="delta">
                    {formatNumber(wonThisMonthCount)} deal won this month
                    {wonThisMonthCount === 1 ? '' : 's'}
                </div>
            </div>
            <div
                className={`metric metric-follow-ups-due ${METRIC_COLORS['follow-ups-due']}`}
            >
                <div className="label">Follow-ups due</div>
                <div className="value">{formatNumber(followUpsDue)}</div>
                <div className="delta">
                    {formatNumber(overdueCount)} overdue,{' '}
                    {formatNumber(upcomingCount)} upcoming
                </div>
            </div>
            <div
                className={`metric metric-late-deals ${METRIC_COLORS['late-deals']}`}
            >
                <div className="label">Deals running late</div>
                <div className="value">{formatNumber(lateDealsCount)}</div>
                <div className="delta">open past expected close</div>
            </div>
        </div>
    );
}

interface RecentActivityProps {
    recent: Activity[];
    dealById: Map<number, Deal>;
    contactNameById: Map<number, string>;
    orgNameById: Map<number, string>;
}

function RecentActivity({
    recent,
    dealById,
    contactNameById,
    orgNameById,
}: RecentActivityProps) {
    if (recent.length === 0) {
        return <EmptyState message="No recent activity." />;
    }
    return (
        <ul className="activity-list">
            {recent.map((activity) => {
                const meta = activityMeta(
                    activity,
                    dealById,
                    contactNameById,
                    orgNameById,
                );
                const attribution = formatActivityAttribution(activity);
                const metaLine = [meta, attribution]
                    .filter(Boolean)
                    .join(' · ');
                const tone = isStageChange(activity)
                    ? 'sea'
                    : activity.type === 'note'
                      ? 'marigold'
                      : activity.type === 'call'
                        ? 'sea'
                        : 'cerulean';
                return (
                    <li key={activity.id} className="activity-item">
                        <div className="activity-body">
                            <div className="activity-who">
                                {activity.description}
                            </div>
                            {metaLine && (
                                <div className="activity-meta">{metaLine}</div>
                            )}
                        </div>
                        <div className="activity-when">
                            {formatDateTime(activity.happened_at)}
                        </div>
                        <span className={`activity-tag ${tone}`}>
                            {isStageChange(activity)
                                ? 'Stage change'
                                : activityTypeLabel(activity.type)}
                        </span>
                    </li>
                );
            })}
        </ul>
    );
}

interface FollowUpsProps {
    upcoming: Activity[];
    overdue: Activity[];
    dealById: Map<number, Deal>;
    contactNameById: Map<number, string>;
    orgNameById: Map<number, string>;
    today: string;
    markDone: (activity: Activity) => Promise<void>;
}

function FollowUps({
    upcoming,
    overdue,
    dealById,
    contactNameById,
    orgNameById,
    today,
    markDone,
}: FollowUpsProps) {
    const followUpsDue = upcoming.length + overdue.length;
    if (followUpsDue === 0) {
        return <EmptyState message="No follow-ups due." />;
    }
    return (
        <>
            {upcoming.length > 0 && (
                <>
                    <h3
                        style={{
                            fontSize: '12px',
                            margin: '0 0 8px',
                            color: '#5C7078',
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            letterSpacing: '0.08em',
                        }}
                    >
                        Upcoming
                    </h3>
                    <ul className="followup-list">
                        {upcoming.map((activity) => {
                            const meta = activityMeta(
                                activity,
                                dealById,
                                contactNameById,
                                orgNameById,
                            );
                            const attribution =
                                formatActivityAttribution(activity);
                            const metaLine = [meta, attribution]
                                .filter(Boolean)
                                .join(' · ');
                            return (
                                <li key={activity.id} className="followup-item">
                                    <div className="followup-body">
                                        <div className="followup-who">
                                            {activity.description}
                                        </div>
                                        {metaLine && (
                                            <div className="followup-meta">
                                                {metaLine}
                                            </div>
                                        )}
                                    </div>
                                    <div className="followup-actions">
                                        <span className="followup-when">
                                            {relativeFollowUpLabel(
                                                activity.follow_up_date,
                                                today,
                                            )}
                                        </span>
                                        <button
                                            type="button"
                                            className="link-button"
                                            aria-label={`Mark “${activity.description}” done`}
                                            onClick={() => markDone(activity)}
                                        >
                                            Done
                                        </button>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                </>
            )}
            {overdue.length > 0 && (
                <>
                    <h3
                        style={{
                            fontSize: '12px',
                            margin: '16px 0 8px',
                            color: '#C92B51',
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            letterSpacing: '0.08em',
                        }}
                    >
                        Overdue
                    </h3>
                    <ul className="followup-list">
                        {overdue.map((activity) => {
                            const meta = activityMeta(
                                activity,
                                dealById,
                                contactNameById,
                                orgNameById,
                            );
                            const attribution =
                                formatActivityAttribution(activity);
                            const metaLine = [meta, attribution]
                                .filter(Boolean)
                                .join(' · ');
                            return (
                                <li
                                    key={activity.id}
                                    className="followup-item followup-item-overdue"
                                >
                                    <div className="followup-body">
                                        <div className="followup-who">
                                            {activity.description}
                                        </div>
                                        {metaLine && (
                                            <div className="followup-meta">
                                                {metaLine}
                                            </div>
                                        )}
                                    </div>
                                    <div className="followup-actions">
                                        <span className="followup-when followup-when-overdue">
                                            Overdue
                                        </span>
                                        <button
                                            type="button"
                                            className="link-button"
                                            aria-label={`Mark “${activity.description}” done`}
                                            onClick={() => markDone(activity)}
                                        >
                                            Done
                                        </button>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                </>
            )}
        </>
    );
}

interface DashboardPageErrorsProps {
    deals: ResourceState<Deal[]>;
    pipeline: ResourceState<PipelinePayload>;
    organizations: ResourceState<Organization[]>;
    contacts: ResourceState<Contact[]>;
}

function DashboardPageErrors({
    deals,
    pipeline,
    organizations,
    contacts,
}: DashboardPageErrorsProps) {
    return (
        <>
            {deals.error && <ErrorNotice message={deals.error} />}
            {pipeline.error && <ErrorNotice message={pipeline.error} />}
            {organizations.error && (
                <ErrorNotice message={organizations.error} />
            )}
            {contacts.error && <ErrorNotice message={contacts.error} />}
        </>
    );
}

interface DashboardChartsProps {
    wonByMonth: Array<{ month: string; won_value_cents: number }>;
    funnel: Record<DealStage, number>;
    currency?: Currency;
}

function DashboardCharts({
    wonByMonth,
    funnel,
    currency = 'USD',
}: DashboardChartsProps) {
    return (
        <div className="charts">
            <section className="chart-panel">
                {wonByMonth.length === 0 ? (
                    <EmptyState message="No won revenue yet." />
                ) : (
                    <LineChart data={wonByMonth} currency={currency} />
                )}
            </section>
            <section className="chart-panel">
                <BarChart funnel={funnel} currency={currency} />
            </section>
        </div>
    );
}

// Reload every dashboard resource when the window regains focus. Extracted
// from DashboardPage to keep its body under the cyclomatic-complexity limit.
function refetchAllResources(
    dashboard: ResourceState<DashboardData>,
    deals: ResourceState<Deal[]>,
    pipeline: ResourceState<PipelinePayload>,
    organizations: ResourceState<Organization[]>,
    contacts: ResourceState<Contact[]>,
) {
    dashboard.reload();
    deals.reload();
    pipeline.reload();
    organizations.reload();
    contacts.reload();
}

// Dashboard data accessors with safe defaults, extracted from DashboardPage
// to keep its body under the cyclomatic-complexity limit.

function dashboardWonByMonth(dashboard: ResourceState<DashboardData>) {
    return dashboard.data?.won_revenue_by_month ?? [];
}

function dashboardOpenPipelineExpected(
    dashboard: ResourceState<DashboardData>,
): number {
    return dashboard.data?.open_pipeline_expected_value_cents ?? 0;
}

function dashboardFunnel(
    dashboard: ResourceState<DashboardData>,
): Record<DealStage, number> {
    return (dashboard.data?.funnel_by_stage ?? {}) as Record<DealStage, number>;
}

function dashboardRecentActivities(
    dashboard: ResourceState<DashboardData>,
): Activity[] {
    return dashboard.data?.recent_activities ?? [];
}

function dashboardUpcomingFollowUps(
    dashboard: ResourceState<DashboardData>,
): Activity[] {
    return dashboard.data?.upcoming_follow_ups ?? [];
}

function dashboardOverdueFollowUps(
    dashboard: ResourceState<DashboardData>,
): Activity[] {
    return dashboard.data?.overdue_follow_ups ?? [];
}

function pipelineColumns(pipeline: ResourceState<PipelinePayload>) {
    return pipeline.data?.columns ?? [];
}

function resourceData<T>(resource: ResourceState<T[]>): T[] {
    return resource.data ?? [];
}

// Computed metrics for the dashboard, extracted from DashboardPage to keep
// its body under the cyclomatic-complexity limit.

function computeOpenDeals(allDeals: Deal[]): Deal[] {
    return allDeals.filter((deal) => isOpenStage(deal.stage));
}

function computeLateDeals(allDeals: Deal[]): Deal[] {
    return allDeals.filter((deal) => isDealLate(deal));
}

function computeWonThisMonth(
    wonByMonth: Array<{ month: string; won_value_cents: number }>,
    allDeals: Deal[],
    today: string,
): { cents: number; count: number } {
    const currentMonth = today.slice(0, 7); // "YYYY-MM"
    const cents =
        wonByMonth.find((row) => row.month === currentMonth)?.won_value_cents ??
        0;
    const count = allDeals.filter(
        (deal) =>
            deal.stage === 'won' &&
            deal.actual_close_date !== null &&
            deal.actual_close_date.slice(0, 7) === currentMonth,
    ).length;
    return { cents, count };
}

export function DashboardPage() {
    const [searchParams, setSearchParams] = useSearchParams();
    const displayCurrency = (
        searchParams.get('currency') ?? 'USD'
    ).toUpperCase() as Currency;
    const dashboard = useResource(
        () => api.dashboard.list(displayCurrency),
        [displayCurrency],
    );
    const deals = useResource(() => api.deals.list(), []);
    const pipeline = useResource(
        () => api.pipeline.list(displayCurrency),
        [displayCurrency],
    );
    const rates = useResource(() => api.exchangeRates.list(), []);
    const organizations = useResource(() => api.organizations.list(), []);
    const contacts = useResource(() => api.contacts.list(), []);
    const toast = useToast();

    // Recompute all figures when the window regains focus, so a deal marked
    // won/lost or a follow-up added/done elsewhere is reflected without a
    // manual refresh.
    const refetchAll = useCallback(() => {
        refetchAllResources(
            dashboard,
            deals,
            pipeline,
            organizations,
            contacts,
        );
    }, [dashboard, deals, pipeline, organizations, contacts]);

    useEffect(() => {
        window.addEventListener('focus', refetchAll);
        return () => window.removeEventListener('focus', refetchAll);
    }, [refetchAll]);

    const wonByMonth = dashboardWonByMonth(dashboard);
    const openPipelineExpected = dashboardOpenPipelineExpected(dashboard);
    const funnel = dashboardFunnel(dashboard);
    const recent = dashboardRecentActivities(dashboard);
    const upcoming = dashboardUpcomingFollowUps(dashboard);
    const overdue = dashboardOverdueFollowUps(dashboard);

    const allDeals = resourceData<Deal>(deals);
    const openDeals = computeOpenDeals(allDeals);
    const rateMap = useMemo(() => {
        const map: Record<string, number> = { USD: 1 };
        for (const r of rates.data?.rates ?? []) {
            if (r.rate !== null) map[r.currency] = r.rate;
        }
        return map;
    }, [rates.data]);
    const openPipelineValue = openDeals.reduce((sum, deal) => {
        const from = rateMap[deal.currency ?? 'USD'] ?? 1;
        const to = rateMap[displayCurrency] ?? 1;
        return sum + Math.round((deal.value_cents / from) * to);
    }, 0);
    const lateDeals = computeLateDeals(allDeals);

    const today = todayString();
    const wonThisMonth = computeWonThisMonth(wonByMonth, allDeals, today);

    const orgNameById = useMemo(() => {
        const map = new Map<number, string>();
        for (const org of resourceData<Organization>(organizations))
            map.set(org.id, org.name);
        return map;
    }, [organizations]);
    const contactNameById = useMemo(() => {
        const map = new Map<number, string>();
        for (const contact of resourceData<Contact>(contacts))
            map.set(contact.id, contact.name);
        return map;
    }, [contacts]);
    const dealById = useMemo(() => {
        const map = new Map<number, Deal>();
        for (const deal of allDeals) map.set(deal.id, deal);
        return map;
    }, [allDeals]);

    // Error/loading states are checked after all hooks so hook order stays
    // identical on every render (React rules of hooks).
    if (dashboard.error) return <ErrorNotice message={dashboard.error} />;
    if (dashboard.loading || !dashboard.data) {
        return (
            <div className="page">
                <PageHeader
                    title="Dashboard"
                    subtitle="How sales are going at a glance."
                />
                <p className="loading">Loading dashboard…</p>
            </div>
        );
    }

    return (
        <div className="page dashboard-page">
            <PageHeader
                title="Dashboard"
                subtitle="How sales are going at a glance."
            />
            <CurrencySelector
                value={displayCurrency}
                rates={rates.data?.rates ?? null}
                onChange={(c) => {
                    const params = new URLSearchParams(searchParams);
                    if (c === 'USD') params.delete('currency');
                    else params.set('currency', c);
                    setSearchParams(params, { replace: true });
                }}
            />

            <DashboardPageErrors
                deals={deals}
                pipeline={pipeline}
                organizations={organizations}
                contacts={contacts}
            />

            <HeadlineMetrics
                openPipelineValue={openPipelineValue}
                openDealsCount={openDeals.length}
                openPipelineExpected={openPipelineExpected}
                wonThisMonthCents={wonThisMonth.cents}
                wonThisMonthCount={wonThisMonth.count}
                followUpsDue={upcoming.length + overdue.length}
                overdueCount={overdue.length}
                upcomingCount={upcoming.length}
                lateDealsCount={lateDeals.length}
                currency={displayCurrency}
            />

            {/* Charts side by side. */}
            <DashboardCharts
                wonByMonth={wonByMonth}
                funnel={funnel}
                currency={displayCurrency}
            />

            {/* Pipeline at a glance. */}
            <section className="pipeline-section">
                <div className="section-head">
                    <h2>Pipeline at a glance</h2>
                    <p className="subtitle">
                        Snapshot of open deals by stage, with per-column value
                        and expected revenue.
                    </p>
                </div>
                <PipelineVisual
                    columns={pipelineColumns(pipeline)}
                    currency={displayCurrency}
                />
            </section>

            {/* Recent activity and follow-ups side by side. */}
            <div className="two-col">
                <section className="list-card">
                    <div className="section-head">
                        <h2>Recent activity</h2>
                    </div>
                    <RecentActivity
                        recent={recent}
                        dealById={dealById}
                        contactNameById={contactNameById}
                        orgNameById={orgNameById}
                    />
                </section>
                <FollowUps
                    upcoming={upcoming}
                    overdue={overdue}
                    dealById={dealById}
                    contactNameById={contactNameById}
                    orgNameById={orgNameById}
                    today={today}
                    markDone={(activity) =>
                        markDone(activity, toast, refetchAll)
                    }
                />
            </div>
        </div>
    );
}

function activityTypeLabel(type: Activity['type']): string {
    return type.charAt(0).toUpperCase() + type.slice(1);
}

// Mark a follow-up done, notify, and refetch. Extracted from DashboardPage to
// keep its body under the complexity limit.
async function markDone(
    activity: Activity,
    toast: ReturnType<typeof useToast>,
    refetchAll: () => void,
) {
    try {
        await api.activities.update(activity.id, { done: true });
        toast.notify('success', `Marked “${activity.description}” done.`);
        refetchAll();
    } catch (err) {
        toast.notify(
            'error',
            `Could not mark the follow-up done: ${errorMessage(err)}`,
        );
    }
}
